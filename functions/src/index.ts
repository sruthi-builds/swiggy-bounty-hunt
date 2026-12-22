import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import {
  handleSwiggyMcpHealth,
  handleSwiggyMcpListTools,
  handleSwiggyMcpToolCall,
  McpToolCallInput,
  McpVertical,
} from './swiggyMcpProxy';

admin.initializeApp();
const db = admin.firestore();

const SWIGGY_MCP_ACCESS_TOKEN = defineSecret('SWIGGY_MCP_ACCESS_TOKEN');

interface RewardSlab {
  id: string;
  minOrder: number;
  maxOrder: number;
  rewardAmount: number;
  label: string;
}

interface RewardRulesConfig {
  fixedRewardAmount?: number;
  cutoffMinutesBeforeArrival?: number;
  slabs?: RewardSlab[];
  maxRedemptionPercent: number;
  expiryDays: number;
  monthlyRewardCap: number;
  nonTransferable: boolean;
  noCashWithdrawal: boolean;
  updatedAt: string;
  updatedBy?: string;
}

const DEFAULT_RULES: RewardRulesConfig = {
  slabs: [
    { id: 'slab-1', minOrder: 0, maxOrder: 249, rewardAmount: 15, label: '₹15 Cashback' },
    { id: 'slab-2', minOrder: 250, maxOrder: 499, rewardAmount: 25, label: '₹25 Cashback' },
    { id: 'slab-3', minOrder: 500, maxOrder: 899, rewardAmount: 40, label: '₹40 Cashback' },
    { id: 'slab-4', minOrder: 900, maxOrder: 1499, rewardAmount: 55, label: '₹55 Cashback' },
    { id: 'slab-5', minOrder: 1500, maxOrder: 99999, rewardAmount: 75, label: '₹75 Cashback' },
  ],
  maxRedemptionPercent: 20,
  expiryDays: 30,
  monthlyRewardCap: 10,
  cutoffMinutesBeforeArrival: 5,
  nonTransferable: true,
  noCashWithdrawal: true,
  updatedAt: new Date().toISOString(),
};

function getMonthKey(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function estimateWeightKg(itemSummary: string, orderAmount: number): number {
  const text = String(itemSummary || '').toLowerCase();
  let totalKg = 0;
  for (const m of text.match(/(\d+(?:\.\d+)?)\s*kg\b/g) ?? []) totalKg += parseFloat(m);
  for (const m of text.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams)\b/g) ?? []) totalKg += parseFloat(m) / 1000;
  for (const m of text.match(/(\d+(?:\.\d+)?)\s*(?:l|litre|litres|liter|liters)\b/g) ?? []) totalKg += parseFloat(m);
  let itemBasedKg = 0;
  for (const part of text.split(/[,+]/).map((s) => s.trim()).filter(Boolean)) {
    const qtyMatch = part.match(/^(\d+)\s*[x×]\s*/);
    const qty = qtyMatch ? Math.min(20, Math.max(1, parseInt(qtyMatch[1], 10))) : 1;
    let perUnit = 0.35;
    if (/bucket|family|party|feast|pack of 6|pack of 12|jumbo/.test(part)) perUnit = 1.2;
    else if (/biryani|thali|pizza|combo|meal|platter|box|rice|atta|grocery|groceries|oil/.test(part)) perUnit = 0.65;
    else if (/coffee|tea|chai|shake|juice|drink|cola|soda|milk|water|bottle|lassi|soup|bowl/.test(part)) perUnit = 0.4;
    else if (/cookie|muffin|brownie|sweet|dessert|chips|snack|bar/.test(part)) perUnit = 0.2;
    itemBasedKg += qty * perUnit;
  }
  const combined = totalKg > 0 ? Math.max(totalKg, itemBasedKg * 0.7) : itemBasedKg;
  const floor = orderAmount > 0 ? Math.min(3.5, orderAmount / 700) : 0.3;
  return Math.min(6.0, Math.max(0.3, Math.max(combined, floor)));
}

function getRewardForOrder(amount: number, itemSummary: string, rules: RewardRulesConfig): number {
  const slabs =
    Array.isArray(rules.slabs) && rules.slabs.length >= 2 ? rules.slabs : DEFAULT_RULES.slabs!;
  const matched =
    slabs.find((s) => amount >= s.minOrder && amount <= s.maxOrder) ?? slabs[slabs.length - 1];
  const base = matched?.rewardAmount ?? 25;
  const wt = estimateWeightKg(itemSummary, amount);
  const weightBonus = wt >= 3.5 ? 20 : wt >= 2.0 ? 10 : wt >= 1.0 ? 5 : 0;
  return Math.min(100, base + weightBonus);
}

function requireAuth(auth?: { uid: string; token: Record<string, unknown> }) {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Sign in is required.');
  }
  return auth;
}

async function requireAdmin(auth?: { uid: string; token: Record<string, unknown> }) {
  const authed = requireAuth(auth);
  if (authed.token.admin === true || authed.token.role === 'admin') {
    return authed;
  }
  const userSnap = await db.doc(`users/${authed.uid}`).get();
  if (userSnap.exists && userSnap.data()?.role === 'admin') {
    return authed;
  }
  throw new HttpsError('permission-denied', 'Admin privileges required.');
}

// ───────────────────────────── 1. Server-Side Bounty Application ─────────────────────────────

export const applyForBounty = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId, etaMinutes, note } = (request.data ?? {}) as {
    bountyId?: string;
    etaMinutes?: number;
    note?: string;
  };
  if (!bountyId) {
    throw new HttpsError('invalid-argument', 'bountyId is required.');
  }

  const safeEta = Math.min(45, Math.max(1, Math.round(Number(etaMinutes ?? 6))));
  const safeNote = String(note ?? '').trim().slice(0, 280) || 'Heading past the gate shortly!';
  const now = new Date().toISOString();
  const monthKey = getMonthKey();

  await db.runTransaction(async (tx) => {
    const bountyRef = db.doc(`bounties/${bountyId}`);
    const userRef = db.doc(`users/${auth.uid}`);
    const appRef = db.doc(`bounties/${bountyId}/applications/${auth.uid}`);
    const counterRef = db.doc(`monthlyRewardCounters/${auth.uid}_${monthKey}`);
    const rulesRef = db.doc('config/rewardRules');

    const [bSnap, uSnap, aSnap, cSnap, rSnap] = await Promise.all([
      tx.get(bountyRef),
      tx.get(userRef),
      tx.get(appRef),
      tx.get(counterRef),
      tx.get(rulesRef),
    ]);

    if (!bSnap.exists) throw new HttpsError('not-found', 'Bounty not found.');
    if (!uSnap.exists) throw new HttpsError('not-found', 'User profile not found.');

    const bounty = bSnap.data()!;
    const user = uSnap.data()!;
    const rules: RewardRulesConfig = rSnap.exists
      ? (rSnap.data() as RewardRulesConfig)
      : DEFAULT_RULES;

    if (user.verifiedStatus !== 'verified') {
      throw new HttpsError('permission-denied', 'Student verification required to apply.');
    }
    if (user.isBlocked === true) {
      throw new HttpsError(
        'permission-denied',
        'Your collector account is blocked following a missing-food report.',
      );
    }
    if (bounty.customerId === auth.uid) {
      throw new HttpsError('failed-precondition', 'Cannot apply to collect your own bounty.');
    }
    if (bounty.status !== 'open') {
      throw new HttpsError('failed-precondition', 'Bounty is no longer accepting applicants.');
    }
    if (aSnap.exists) {
      throw new HttpsError('already-exists', 'You have already applied for this bounty.');
    }
    const rewardedCount = cSnap.exists ? Number(cSnap.data()?.rewardedCount ?? 0) : 0;
    if (rewardedCount >= rules.monthlyRewardCap) {
      throw new HttpsError(
        'resource-exhausted',
        `Monthly reward limit reached (${rewardedCount}/${rules.monthlyRewardCap}).`,
      );
    }

    tx.set(appRef, {
      collectorId: auth.uid,
      bountyId,
      campusId: bounty.campusId,
      collectorSnapshot: {
        uid: auth.uid,
        name: String(user.displayName ?? 'SNUC Student'),
        ratingAvg: Number(user.ratingAvg ?? 5.0),
        ratingCount: Number(user.ratingCount ?? 0),
        reliabilityScore: Number(user.reliabilityScore ?? 100),
        completedAsCollector: Number(user.completedAsCollector ?? 0),
        hostelBlock: String(user.hostelBlock ?? ''),
      },
      etaMinutes: safeEta,
      note: safeNote,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    tx.update(bountyRef, {
      applicationCount: Number(bounty.applicationCount ?? 0) + 1,
      updatedAt: now,
    });

    tx.set(db.collection('notifications').doc(), {
      recipientUid: bounty.customerId,
      title: `New applicant for ${bounty.orderId}`,
      body: `${user.displayName ?? 'A verified student'} offered to collect in ~${safeEta} mins.`,
      type: 'application',
      bountyId,
      read: false,
      createdAt: now,
    });
  });

  return { ok: true, bountyId };
});

// ───────────────────────────── 2. Atomic Collector Selection ─────────────────────────────

export const selectCollector = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId, collectorId } = (request.data ?? {}) as {
    bountyId?: string;
    collectorId?: string;
  };
  if (!bountyId || !collectorId) {
    throw new HttpsError('invalid-argument', 'bountyId and collectorId are required.');
  }

  const now = new Date().toISOString();
  const appsRef = db.collection(`bounties/${bountyId}/applications`);
  const appsSnap = await appsRef.get();

  await db.runTransaction(async (tx) => {
    const bountyRef = db.doc(`bounties/${bountyId}`);
    const chosenRef = db.doc(`bounties/${bountyId}/applications/${collectorId}`);
    const secretRef = db.doc(`bountySecrets/${bountyId}`);

    const [bSnap, cSnap] = await Promise.all([tx.get(bountyRef), tx.get(chosenRef)]);
    if (!bSnap.exists) throw new HttpsError('not-found', 'Bounty not found.');
    const bounty = bSnap.data()!;
    if (bounty.customerId !== auth.uid) {
      throw new HttpsError('permission-denied', 'Only the order owner can select a collector.');
    }
    if (bounty.status !== 'open') {
      throw new HttpsError('failed-precondition', 'Bounty is no longer open for selection.');
    }
    if (!cSnap.exists || cSnap.data()?.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Selected applicant is not pending.');
    }

    const chosen = cSnap.data()!;
    const timeline = Array.isArray(bounty.statusTimeline) ? bounty.statusTimeline : [];

    tx.update(bountyRef, {
      status: 'assigned',
      selectedCollectorId: collectorId,
      selectedCollectorSnapshot: chosen.collectorSnapshot,
      statusTimeline: [...timeline, { status: 'assigned', at: now, byUid: auth.uid }],
      updatedAt: now,
    });

    tx.update(secretRef, { selectedCollectorId: collectorId });

    appsSnap.docs.forEach((docSnap) => {
      if (docSnap.data()?.status !== 'pending') return;
      tx.update(docSnap.ref, {
        status: docSnap.id === collectorId ? 'accepted' : 'expired',
        updatedAt: now,
      });
    });

    tx.set(db.collection('notifications').doc(), {
      recipientUid: collectorId,
      title: `You’ve been selected for ${bounty.orderId}!`,
      body: `Pick up at ${bounty.pickupPoint?.label ?? 'Main Gate'} → ${bounty.handoverLocation?.label ?? 'Hostel'}.`,
      type: 'selection',
      bountyId,
      read: false,
      createdAt: now,
    });
  });

  return { ok: true, bountyId, selectedCollectorId: collectorId };
});

// ───────────────────────────── 2b. Collector Release / Cancel With Reason ─────────────────────────────

export const releaseBounty = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId, reason } = (request.data ?? {}) as { bountyId?: string; reason?: string };
  const cleanReason = String(reason ?? '').trim().slice(0, 300);
  if (!bountyId || cleanReason.length < 3) {
    throw new HttpsError('invalid-argument', 'bountyId and a short reason are required.');
  }

  const now = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    const bountyRef = db.doc(`bounties/${bountyId}`);
    const secretRef = db.doc(`bountySecrets/${bountyId}`);
    const appRef = db.doc(`bounties/${bountyId}/applications/${auth.uid}`);
    const userRef = db.doc(`users/${auth.uid}`);

    const [bSnap, aSnap, uSnap] = await Promise.all([
      tx.get(bountyRef),
      tx.get(appRef),
      tx.get(userRef),
    ]);
    if (!bSnap.exists) throw new HttpsError('not-found', 'Bounty not found.');
    const bounty = bSnap.data()!;
    if (bounty.selectedCollectorId !== auth.uid) {
      throw new HttpsError('permission-denied', 'Only the assigned collector can cancel.');
    }
    if (bounty.status !== 'assigned' && bounty.status !== 'heading_to_pickup') {
      throw new HttpsError('failed-precondition', 'Cannot cancel after collecting the order.');
    }

    const collectorName = String(uSnap.data()?.displayName ?? 'Collector');
    const timeline = Array.isArray(bounty.statusTimeline) ? bounty.statusTimeline : [];

    tx.update(bountyRef, {
      status: 'open',
      selectedCollectorId: null,
      selectedCollectorSnapshot: null,
      lastCancelReason: cleanReason,
      lastCancelledByName: collectorName,
      lastCancelledAt: now,
      statusTimeline: [...timeline, { status: 'open', at: now, byUid: auth.uid }],
      updatedAt: now,
    });
    tx.update(secretRef, { selectedCollectorId: null });
    if (aSnap.exists) {
      tx.update(appRef, { status: 'withdrawn', updatedAt: now });
    }
    tx.set(db.collection('notifications').doc(), {
      recipientUid: bounty.customerId,
      title: `${collectorName} cancelled ${bounty.orderId}`,
      body: `Reason: "${cleanReason}". Your bounty is open again for other collectors.`,
      type: 'status',
      bountyId,
      read: false,
      createdAt: now,
    });
  });

  return { ok: true };
});

// ───────────────────────────── 2. Server-Side Pickup OTP Verification ─────────────────────────────

export const verifyPickupOtp = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId, enteredOtp } = (request.data ?? {}) as {
    bountyId?: string;
    enteredOtp?: string;
  };
  const cleanOtp = String(enteredOtp ?? '').trim();
  if (!bountyId || !/^\d{4}$/.test(cleanOtp)) {
    throw new HttpsError('invalid-argument', 'Valid bountyId and 4-digit OTP are required.');
  }

  const now = new Date().toISOString();
  let matched = false;

  await db.runTransaction(async (tx) => {
    const bountyRef = db.doc(`bounties/${bountyId}`);
    const secretRef = db.doc(`bountySecrets/${bountyId}`);
    const [bSnap, sSnap] = await Promise.all([tx.get(bountyRef), tx.get(secretRef)]);

    if (!bSnap.exists || !sSnap.exists) {
      throw new HttpsError('not-found', 'Bounty or OTP secret not found.');
    }
    const bounty = bSnap.data()!;
    const secret = sSnap.data()!;

    if (bounty.selectedCollectorId !== auth.uid) {
      throw new HttpsError('permission-denied', 'Only the assigned collector can verify Pickup OTP.');
    }
    if (Number(secret.attempts ?? 0) >= 10) {
      throw new HttpsError('resource-exhausted', 'Maximum OTP attempts exceeded.');
    }

    if (String(secret.pickupOtp) !== cleanOtp) {
      tx.update(secretRef, { attempts: Number(secret.attempts ?? 0) + 1 });
      return;
    }

    matched = true;
    const timeline = Array.isArray(bounty.statusTimeline) ? bounty.statusTimeline : [];
    tx.update(secretRef, { verified: true });
    tx.update(bountyRef, {
      pickupOtpVerified: true,
      status: 'collected',
      statusTimeline: [...timeline, { status: 'collected', at: now, byUid: auth.uid }],
      updatedAt: now,
    });
    if (bounty.orderId) {
      tx.update(db.doc(`orders/${bounty.orderId}`), {
        status: 'picked_up',
        updatedAt: now,
      });
    }
    tx.set(db.collection('notifications').doc(), {
      recipientUid: bounty.customerId,
      title: `Order ${bounty.orderId} collected!`,
      body: 'Pickup OTP verified by your assigned collector.',
      type: 'status',
      bountyId,
      read: false,
      createdAt: now,
    });
  });

  return { ok: true, verified: matched };
});

// ───────────────────────────── 3. Authoritative Status, Cap & Wallet Credit ─────────────────────────────

const ALLOWED_NEXT: Record<string, string> = {
  assigned: 'heading_to_pickup',
  collected: 'out_for_handover',
  out_for_handover: 'delivered',
};

async function performStatusAdvance(uid: string, bountyId: string, nextStatus: string) {
  const now = new Date().toISOString();
  const monthKey = getMonthKey();
  let rewardCredited = 0;

  await db.runTransaction(async (tx) => {
    const bountyRef = db.doc(`bounties/${bountyId}`);
    const rulesRef = db.doc('config/rewardRules');
    const [bSnap, rulesSnap] = await Promise.all([tx.get(bountyRef), tx.get(rulesRef)]);

    if (!bSnap.exists) throw new HttpsError('not-found', 'Bounty not found.');
    const bounty = bSnap.data()!;
    if (bounty.selectedCollectorId !== uid) {
      throw new HttpsError('permission-denied', 'Only the assigned collector can update status.');
    }
    if (ALLOWED_NEXT[bounty.status] !== nextStatus) {
      throw new HttpsError(
        'failed-precondition',
        `Invalid status transition: ${bounty.status} → ${nextStatus}.`,
      );
    }

    const timeline = Array.isArray(bounty.statusTimeline) ? bounty.statusTimeline : [];
    const updates: Record<string, unknown> = {
      status: nextStatus,
      statusTimeline: [...timeline, { status: nextStatus, at: now, byUid: uid }],
      updatedAt: now,
    };

    if (nextStatus === 'delivered' && !bounty.rewardCredited) {
      if (!bounty.pickupOtpVerified) {
        throw new HttpsError('failed-precondition', 'Pickup OTP must be verified before delivery.');
      }

      const rules: RewardRulesConfig = rulesSnap.exists
        ? (rulesSnap.data() as RewardRulesConfig)
        : DEFAULT_RULES;
      // Recompute reward authoritatively from order value slab + approx package weight (capped at ₹100)
      const rewardAmount = getRewardForOrder(
        Number(bounty.prepaidAmount ?? 0),
        String(bounty.itemSummary ?? ''),
        rules,
      );

      const counterId = `${uid}_${monthKey}`;
      const counterRef = db.doc(`monthlyRewardCounters/${counterId}`);
      const walletRef = db.doc(`wallets/${uid}`);
      const txRef = db.doc(`walletTransactions/credit_${bountyId}`);

      const [cSnap, wSnap, existingTxSnap] = await Promise.all([
        tx.get(counterRef),
        tx.get(walletRef),
        tx.get(txRef),
      ]);

      const currentCount = cSnap.exists ? Number(cSnap.data()?.rewardedCount ?? 0) : 0;
      const bountyIds = cSnap.exists && Array.isArray(cSnap.data()?.bountyIds)
        ? (cSnap.data()!.bountyIds as string[])
        : [];

      updates.deliveredAt = now;

      if (!existingTxSnap.exists && currentCount < rules.monthlyRewardCap) {
        updates.rewardCredited = true;
        updates.rewardAmount = rewardAmount;
        rewardCredited = rewardAmount;

        tx.set(counterRef, {
          id: counterId,
          uid,
          monthKey,
          campusId: bounty.campusId,
          rewardedCount: currentCount + 1,
          capLimit: rules.monthlyRewardCap,
          bountyIds: [...bountyIds, bountyId],
          updatedAt: now,
        });

        const w = wSnap.exists
          ? wSnap.data()!
          : {
              uid,
              availableBalance: 0,
              totalEarned: 0,
              totalRedeemed: 0,
              expiringSoonAmount: 0,
              nextExpiryDays: null,
              pendingRedemption: 0,
            };
        tx.set(walletRef, {
          ...w,
          availableBalance: Number(w.availableBalance ?? 0) + rewardAmount,
          totalEarned: Number(w.totalEarned ?? 0) + rewardAmount,
          updatedAt: now,
        });

        tx.set(txRef, {
          txId: `credit_${bountyId}`,
          uid,
          type: 'credit_bounty',
          amount: rewardAmount,
          remainingAmount: rewardAmount,
          bountyId,
          orderId: bounty.orderId,
          description: `Cashback · ${bounty.restaurantName} (${bounty.handoverLocation?.label ?? 'Campus'})`,
          status: 'completed',
          expiresAt: new Date(Date.now() + rules.expiryDays * 86_400_000).toISOString(),
          createdAt: now,
        });
      }

      if (bounty.orderId) {
        tx.update(db.doc(`orders/${bounty.orderId}`), {
          status: 'delivered',
          updatedAt: now,
        });
      }
      tx.update(db.doc(`users/${uid}`), {
        completedAsCollector: admin.firestore.FieldValue.increment(1),
        updatedAt: now,
      });
      tx.update(db.doc(`users/${bounty.customerId}`), {
        completedAsCustomer: admin.firestore.FieldValue.increment(1),
        updatedAt: now,
      });
      tx.set(db.collection('notifications').doc(), {
        recipientUid: bounty.customerId,
        title: `Order ${bounty.orderId} delivered!`,
        body: `Handed over at ${bounty.handoverLocation?.label ?? 'your location'}.`,
        type: 'status',
        bountyId,
        read: false,
        createdAt: now,
      });
    }

    tx.update(bountyRef, updates);
  });

  return { ok: true, rewardCredited };
}

export const advanceBountyStatus = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId, nextStatus } = (request.data ?? {}) as {
    bountyId?: string;
    nextStatus?: string;
  };
  if (!bountyId || !nextStatus) {
    throw new HttpsError('invalid-argument', 'bountyId and nextStatus are required.');
  }
  return performStatusAdvance(auth.uid, bountyId, nextStatus);
});

export const completeBounty = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { bountyId } = (request.data ?? {}) as { bountyId?: string };
  if (!bountyId) {
    throw new HttpsError('invalid-argument', 'bountyId is required.');
  }
  return performStatusAdvance(auth.uid, bountyId, 'delivered');
});

// ───────────────────────────── 4. FIFO Wallet Redemption (Max 20% Cap) ─────────────────────────────

export const redeemWalletCredit = onCall(async (request) => {
  const auth = requireAuth(request.auth);
  const { amount, eligibleCartValue } = (request.data ?? {}) as {
    amount?: number;
    eligibleCartValue?: number;
  };
  const reqAmount = Math.floor(Number(amount ?? 0));
  const cartValue = Math.max(0, Number(eligibleCartValue ?? 0));

  if (reqAmount <= 0 || cartValue <= 0) {
    throw new HttpsError('invalid-argument', 'Positive amount and eligibleCartValue are required.');
  }

  const now = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const walletRef = db.doc(`wallets/${auth.uid}`);
    const rulesRef = db.doc('config/rewardRules');
    const lotsQuery = db
      .collection('walletTransactions')
      .where('uid', '==', auth.uid)
      .where('type', '==', 'credit_bounty');

    const [wSnap, rulesSnap, lotsSnap] = await Promise.all([
      tx.get(walletRef),
      tx.get(rulesRef),
      tx.get(lotsQuery),
    ]);

    if (!wSnap.exists) throw new HttpsError('not-found', 'Wallet not found.');
    const rules: RewardRulesConfig = rulesSnap.exists
      ? (rulesSnap.data() as RewardRulesConfig)
      : DEFAULT_RULES;

    const maxAllowed = Math.floor((cartValue * rules.maxRedemptionPercent) / 100);
    if (reqAmount > maxAllowed) {
      throw new HttpsError(
        'failed-precondition',
        `Cannot redeem more than ₹${maxAllowed} (${rules.maxRedemptionPercent}% cap).`,
      );
    }

    const w = wSnap.data()!;
    if (Number(w.availableBalance ?? 0) < reqAmount) {
      throw new HttpsError('failed-precondition', 'Insufficient wallet balance.');
    }

    // FIFO consumption across earliest-expiring non-expired credit lots
    const nowMs = Date.now();
    const activeLots = lotsSnap.docs
      .filter((d) => {
        const data = d.data();
        return (
          data.status === 'completed' &&
          Number(data.remainingAmount ?? 0) > 0 &&
          (!data.expiresAt || new Date(String(data.expiresAt)).getTime() > nowMs)
        );
      })
      .sort((a, b) =>
        String(a.data().expiresAt ?? '9999').localeCompare(String(b.data().expiresAt ?? '9999')),
      );

    let remainingToConsume = reqAmount;
    for (const lot of activeLots) {
      if (remainingToConsume <= 0) break;
      const lotRem = Number(lot.data().remainingAmount ?? 0);
      const take = Math.min(lotRem, remainingToConsume);
      tx.update(lot.ref, { remainingAmount: lotRem - take });
      remainingToConsume -= take;
    }

    tx.update(walletRef, {
      availableBalance: Number(w.availableBalance) - reqAmount,
      totalRedeemed: Number(w.totalRedeemed ?? 0) + reqAmount,
      pendingRedemption: Number(w.pendingRedemption ?? 0) + reqAmount,
      updatedAt: now,
    });

    const txId = `debit_${Date.now()}`;
    tx.set(db.doc(`walletTransactions/${txId}`), {
      txId,
      uid: auth.uid,
      type: 'debit_redemption',
      amount: -reqAmount,
      remainingAmount: 0,
      bountyId: null,
      orderId: 'NEXT-ORDER',
      description: `Reserved for next Swiggy order (₹${cartValue} cart · ${rules.maxRedemptionPercent}% cap)`,
      status: 'applied_to_next_order',
      expiresAt: null,
      createdAt: now,
    });
  });

  return { ok: true, redeemed: reqAmount };
});

export const redeemWallet = redeemWalletCredit;

// ───────────────────────────── 5. Admin Actions ─────────────────────────────

export const adminReviewVerification = onCall(async (request) => {
  const adminAuth = await requireAdmin(request.auth);
  const { requestId, targetUid, decision, reviewNote } = (request.data ?? {}) as {
    requestId?: string;
    targetUid?: string;
    decision?: 'approved' | 'rejected';
    reviewNote?: string;
  };
  if (!requestId || !targetUid || (decision !== 'approved' && decision !== 'rejected')) {
    throw new HttpsError('invalid-argument', 'Invalid verification review parameters.');
  }

  const now = new Date().toISOString();
  const batch = db.batch();
  batch.update(db.doc(`verificationRequests/${requestId}`), {
    status: decision,
    reviewedBy: adminAuth.uid,
    reviewedAt: now,
    ...(reviewNote ? { reviewNote } : {}),
  });
  batch.update(db.doc(`users/${targetUid}`), {
    verifiedStatus: decision === 'approved' ? 'verified' : 'rejected',
    updatedAt: now,
  });
  await batch.commit();
  return { ok: true };
});

export const adminResolveDispute = onCall(async (request) => {
  await requireAdmin(request.auth);
  const { disputeId, resolutionNote } = (request.data ?? {}) as {
    disputeId?: string;
    resolutionNote?: string;
  };
  if (!disputeId || !resolutionNote?.trim()) {
    throw new HttpsError('invalid-argument', 'disputeId and resolutionNote are required.');
  }
  await db.doc(`disputes/${disputeId}`).update({
    status: 'resolved',
    resolutionNote: resolutionNote.trim(),
    resolvedAt: new Date().toISOString(),
  });
  return { ok: true };
});

export const adminUpdateRewardRules = onCall(async (request) => {
  const adminAuth = await requireAdmin(request.auth);
  const {
    cutoffMinutesBeforeArrival,
    slabs,
    monthlyRewardCap,
    maxRedemptionPercent,
    expiryDays,
  } = (request.data ?? {}) as Partial<RewardRulesConfig>;
  const safeSlabs =
    Array.isArray(slabs) && slabs.length >= 2
      ? slabs.map((s) => {
          const rewardAmount = Math.min(200, Math.max(5, Math.round(Number(s.rewardAmount))));
          return {
            id: String(s.id),
            minOrder: Math.max(0, Number(s.minOrder)),
            maxOrder: Math.max(Number(s.minOrder), Number(s.maxOrder)),
            rewardAmount,
            label: `₹${rewardAmount} Cashback`,
          };
        })
      : DEFAULT_RULES.slabs!;
  const safeCutoff = Math.min(30, Math.max(1, Math.round(Number(cutoffMinutesBeforeArrival ?? 5))));
  const safeCap = Math.min(50, Math.max(1, Number(monthlyRewardCap ?? 10)));
  const safePct = Math.min(50, Math.max(5, Number(maxRedemptionPercent ?? 20)));
  const safeExpiry = Math.min(365, Math.max(7, Number(expiryDays ?? 30)));

  await db.doc('config/rewardRules').set({
    fixedRewardAmount: safeSlabs[1]?.rewardAmount ?? 25,
    cutoffMinutesBeforeArrival: safeCutoff,
    slabs: safeSlabs,
    monthlyRewardCap: safeCap,
    maxRedemptionPercent: safePct,
    expiryDays: safeExpiry,
    nonTransferable: true,
    noCashWithdrawal: true,
    updatedAt: new Date().toISOString(),
    updatedBy: adminAuth.uid,
  });
  return { ok: true };
});

export const adminToggleBlockCollector = onCall(async (request) => {
  await requireAdmin(request.auth);
  const { targetUid, blocked, reason } = (request.data ?? {}) as {
    targetUid?: string;
    blocked?: boolean;
    reason?: string;
  };
  if (!targetUid || typeof blocked !== 'boolean') {
    throw new HttpsError('invalid-argument', 'targetUid and blocked boolean are required.');
  }
  await db.doc(`users/${targetUid}`).update({
    isBlocked: blocked,
    blockedReason: blocked
      ? String(reason ?? 'Blocked by Swiggy Admin after missing-item report.').slice(0, 300)
      : '',
    updatedAt: new Date().toISOString(),
  });
  return { ok: true };
});

// ───────────────────────────── 6. Production Swiggy MCP Read-Only HTTP Proxy ─────────────────────────────

export const swiggyMcpProxy = onRequest(
  {
    cors: true,
    secrets: [SWIGGY_MCP_ACCESS_TOKEN],
    timeoutSeconds: 30,
  },
  async (req, res) => {
    const env = {
      foodUrl: process.env.SWIGGY_FOOD_MCP_URL,
      instamartUrl: process.env.SWIGGY_IM_MCP_URL,
      accessToken: SWIGGY_MCP_ACCESS_TOKEN.value() || process.env.SWIGGY_MCP_ACCESS_TOKEN,
      timeoutMs: process.env.SWIGGY_MCP_TIMEOUT_MS
        ? Number(process.env.SWIGGY_MCP_TIMEOUT_MS)
        : 8000,
    };

    const path = req.path || '/';
    if (req.method === 'GET' && path.endsWith('/health')) {
      const out = handleSwiggyMcpHealth(env);
      res.status(out.status).json(out.body);
      return;
    }

    if (req.method === 'GET' && path.endsWith('/tools')) {
      const vertical = String(req.query.vertical ?? 'food') as McpVertical;
      const out = await handleSwiggyMcpListTools(vertical, env);
      res.status(out.status).json(out.body);
      return;
    }

    if (req.method === 'POST' && path.endsWith('/call')) {
      const payload = (req.body ?? {}) as McpToolCallInput;
      const out = await handleSwiggyMcpToolCall(payload, env);
      res.status(out.status).json(out.body);
      return;
    }

    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Unknown MCP proxy route.' });
  },
);
