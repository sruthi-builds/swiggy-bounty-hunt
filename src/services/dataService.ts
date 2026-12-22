import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, isFirebaseConfigured, useCloudFunctions } from '../config/firebase';
import { DEFAULT_CAMPUSES, DEFAULT_REWARD_RULES } from '../config/defaultCampus';
import {
  ActiveMode,
  AdminUserCapRow,
  Bounty,
  BountyApplication,
  BountyStatus,
  CampusConfig,
  CampusLocationNode,
  Dispute,
  MonthlyRewardCounter,
  NotificationItem,
  Order,
  RewardRulesConfig,
  RewardSlab,
  UserProfile,
  VerificationRequest,
  WalletSummary,
  WalletTransaction,
} from '../types';
import { generateOrderId, generateOtp, getCurrentMonthKey } from '../utils/formatters';
import { calculateBountyReward, findRewardSlab } from '../utils/rewardCalculator';
import { subscribeDemoState, updateDemoState, resetDemoState } from './demoStore';

const SAMPLE_RESTAURANTS = [
  {
    name: 'A2B - Adyar Ananda Bhavan',
    items: 'Ghee Roast Dosa, Paneer Butter Masala, 2× Filter Coffee',
    amount: 420,
    eta: 14,
  },
  {
    name: 'Behrouz Biryani',
    items: 'Royal Paneer Biryani, Mint Raita, Gulab Jamun (2 pcs)',
    amount: 399,
    eta: 16,
  },
  {
    name: 'Domino’s Pizza',
    items: 'Margherita Medium, Stuffed Garlic Bread, Pepsi (475 ml)',
    amount: 540,
    eta: 19,
  },
  {
    name: 'Chai Kings',
    items: 'Dum Chai Flask (500 ml), Bun Butter Jam ×2, Veg Puff',
    amount: 240,
    eta: 11,
  },
  {
    name: 'SS Hyderabad Biryani',
    items: 'Chicken Bucket Biryani (Serves 3), Bread Halwa, Egg ×2',
    amount: 1090,
    eta: 24,
  },
  {
    name: 'Wow! Momo',
    items: 'Pan-Fried Schezwan Momos (8 pcs), Darjeeling Steam Momos',
    amount: 345,
    eta: 15,
  },
  {
    name: 'KFC',
    items: 'Zinger Burger Meal, 4pc Hot Wings, Choco Lava Cake',
    amount: 625,
    eta: 21,
  },
  {
    name: 'Subway',
    items: 'Paneer Tikka Sub (6-inch), Cookies ×2, Cold Coffee',
    amount: 315,
    eta: 13,
  },
  {
    name: 'Sangeetha Veg Restaurant',
    items: 'Mini Tiffin Combo, Medu Vada (2 pcs), Masala Chai',
    amount: 265,
    eta: 12,
  },
  {
    name: 'Faasos - Wraps & Rolls',
    items: 'Cheese Melt Paneer Wrap, Masala Wedges, Thums Up',
    amount: 468,
    eta: 17,
  },
  {
    name: 'Baskin Robbins',
    items: 'Belgian Chocolate Tub (500 ml), Mississippi Mud Scoop',
    amount: 720,
    eta: 18,
  },
  {
    name: 'The Bowl Company',
    items: 'Burnt Garlic Fried Rice + Chilli Paneer Bowl, Spring Rolls',
    amount: 520,
    eta: 20,
  },
];

let lastSampleIndex = -1;
function pickNextSampleRestaurant() {
  let idx = Math.floor(Math.random() * SAMPLE_RESTAURANTS.length);
  if (idx === lastSampleIndex) {
    idx = (idx + 1) % SAMPLE_RESTAURANTS.length;
  }
  lastSampleIndex = idx;
  return SAMPLE_RESTAURANTS[idx];
}

// ───────────────────────────── Real-Time Subscriptions ─────────────────────────────

export function subscribeCampuses(cb: (campuses: CampusConfig[]) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.campuses));
  }
  return onSnapshot(
    collection(db, 'campuses'),
    (snap) => {
      if (snap.empty) {
        cb(DEFAULT_CAMPUSES);
        return;
      }
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CampusConfig));
    },
    (err) => {
      console.warn('Campuses listener error:', err.message);
      cb(DEFAULT_CAMPUSES);
    },
  );
}

export function subscribeRewardRules(cb: (rules: RewardRulesConfig) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.rewardRules));
  }
  return onSnapshot(
    doc(db, 'config', 'rewardRules'),
    (snap) => {
      if (!snap.exists()) {
        cb(DEFAULT_REWARD_RULES);
        return;
      }
      cb(snap.data() as RewardRulesConfig);
    },
    (err) => {
      console.warn('Reward rules listener error:', err.message);
      cb(DEFAULT_REWARD_RULES);
    },
  );
}

export function subscribeOrders(customerId: string, cb: (orders: Order[]) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) =>
      cb(
        Object.values(s.orders)
          .filter((o) => o.customerId === customerId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    );
  }
  const q = query(collection(db, 'orders'), where('customerId', '==', customerId));
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs
          .map((d) => d.data() as Order)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    (err) => {
      console.warn('Orders listener error:', err.message);
      cb([]);
    },
  );
}

export function subscribeOrder(orderId: string, cb: (order: Order | null) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.orders[orderId] ?? null));
  }
  if (!orderId || orderId === 'new') {
    cb(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      cb(snap.exists() ? (snap.data() as Order) : null);
    },
    (err) => {
      console.warn('Order listener error:', err.message);
      cb(null);
    },
  );
}

export function subscribeBounties(campusId: string, cb: (bounties: Bounty[]) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) =>
      cb(
        Object.values(s.bounties)
          .filter((b) => b.campusId === campusId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    );
  }
  const q = query(collection(db, 'bounties'), where('campusId', '==', campusId));
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs
          .map((d) => d.data() as Bounty)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    (err) => {
      console.warn('Bounties listener error:', err.message);
      cb([]);
    },
  );
}

export function subscribeApplications(
  bountyId: string,
  cb: (apps: BountyApplication[]) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.applications[bountyId] ?? []));
  }
  return onSnapshot(
    collection(db, 'bounties', bountyId, 'applications'),
    (snap) => {
      cb(
        snap.docs
          .map((d) => d.data() as BountyApplication)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      );
    },
    (err) => {
      console.warn('Applications listener error:', err.message);
      cb([]);
    },
  );
}

export function subscribeCollectorApplications(
  collectorUid: string,
  cb: (map: Record<string, BountyApplication[]>) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.applications));
  }
  const q = query(collectionGroup(db, 'applications'), where('collectorId', '==', collectorUid));
  return onSnapshot(
    q,
    (snap) => {
      const grouped: Record<string, BountyApplication[]> = {};
      snap.docs.forEach((d) => {
        const app = d.data() as BountyApplication;
        if (!grouped[app.bountyId]) grouped[app.bountyId] = [];
        grouped[app.bountyId].push(app);
      });
      cb(grouped);
    },
    (err) => {
      console.warn('Collector applications listener error:', err.message);
      cb({});
    },
  );
}

export function subscribeBountyOtp(bountyId: string, cb: (otp: string | null) => void): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.bountySecrets[bountyId]?.pickupOtp ?? null));
  }
  return onSnapshot(
    doc(db, 'bountySecrets', bountyId),
    (snap) => {
      cb(snap.exists() ? (snap.data().pickupOtp as string) : null);
    },
    (err) => {
      console.warn('Pickup OTP listener error (expected for non-owners):', err.message);
      cb(null);
    },
  );
}

export function subscribeWallet(uid: string, cb: (w: WalletSummary) => void): () => void {
  const emptyWallet: WalletSummary = {
    uid,
    availableBalance: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    expiringSoonAmount: 0,
    nextExpiryDays: null,
    pendingRedemption: 0,
    updatedAt: new Date().toISOString(),
  };
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.wallets[uid] ?? emptyWallet));
  }
  return onSnapshot(
    doc(db, 'wallets', uid),
    (snap) => {
      cb(snap.exists() ? (snap.data() as WalletSummary) : emptyWallet);
    },
    (err) => {
      console.warn('Wallet listener error:', err.message);
      cb(emptyWallet);
    },
  );
}

export function subscribeWalletTransactions(
  uid: string,
  cb: (txs: WalletTransaction[]) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) =>
      cb(
        s.walletTransactions
          .filter((t) => t.uid === uid)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    );
  }
  const q = query(collection(db, 'walletTransactions'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs
          .map((d) => d.data() as WalletTransaction)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    (err) => {
      console.warn('Wallet transactions listener error:', err.message);
      cb([]);
    },
  );
}

export function subscribeMonthlyCounter(
  uid: string,
  campusId: string,
  capLimit: number,
  cb: (counter: MonthlyRewardCounter) => void,
): () => void {
  const monthKey = getCurrentMonthKey();
  const id = `${uid}_${monthKey}`;
  const fallback: MonthlyRewardCounter = {
    id,
    uid,
    monthKey,
    campusId,
    rewardedCount: 0,
    capLimit,
    bountyIds: [],
    updatedAt: new Date().toISOString(),
  };
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => cb(s.monthlyCounters[id] ?? fallback));
  }
  return onSnapshot(
    doc(db, 'monthlyRewardCounters', id),
    (snap) => {
      cb(snap.exists() ? (snap.data() as MonthlyRewardCounter) : fallback);
    },
    (err) => {
      console.warn('Monthly counter listener error:', err.message);
      cb(fallback);
    },
  );
}

export function subscribeNotifications(
  uid: string,
  cb: (items: NotificationItem[]) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) =>
      cb(
        s.notifications
          .filter((n) => n.recipientUid === uid)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    );
  }
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    (err) => {
      console.warn('Notifications listener error:', err.message);
      cb([]);
    },
  );
}

export function subscribeAdminData(
  campusId: string,
  cb: (data: {
    verifications: VerificationRequest[];
    disputes: Dispute[];
    caps: AdminUserCapRow[];
  }) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return subscribeDemoState((s) => {
      const monthKey = getCurrentMonthKey();
      const caps: AdminUserCapRow[] = Object.values(s.users)
        .filter((u) => u.campusId === campusId && u.role === 'student')
        .map((u) => {
          const counter = s.monthlyCounters[`${u.uid}_${monthKey}`];
          return {
            uid: u.uid,
            displayName: u.displayName,
            email: u.email,
            studentId: u.studentId,
            campusId: u.campusId,
            rewardedCount: counter?.rewardedCount ?? 0,
            capLimit: s.rewardRules.monthlyRewardCap,
            monthKey,
            verifiedStatus: u.verifiedStatus,
            isBlocked: u.isBlocked ?? false,
            blockedReason: u.blockedReason ?? '',
          };
        })
        .sort((a, b) => b.rewardedCount - a.rewardedCount);
      cb({
        verifications: s.verificationRequests.filter((v) => v.campusId === campusId),
        disputes: s.disputes.filter((d) => d.campusId === campusId),
        caps,
      });
    });
  }

  let verifications: VerificationRequest[] = [];
  let disputes: Dispute[] = [];
  let users: UserProfile[] = [];
  let counters: MonthlyRewardCounter[] = [];
  const emit = () => {
    const monthKey = getCurrentMonthKey();
    const caps: AdminUserCapRow[] = users
      .filter((u) => u.role === 'student')
      .map((u) => {
        const c = counters.find((x) => x.uid === u.uid && x.monthKey === monthKey);
        return {
          uid: u.uid,
          displayName: u.displayName,
          email: u.email,
          studentId: u.studentId,
          campusId: u.campusId,
          rewardedCount: c?.rewardedCount ?? 0,
          capLimit: c?.capLimit ?? 10,
          monthKey,
          verifiedStatus: u.verifiedStatus,
          isBlocked: u.isBlocked ?? false,
          blockedReason: u.blockedReason ?? '',
        };
      });
    cb({ verifications, disputes, caps });
  };

  const u1 = onSnapshot(
    query(collection(db, 'verificationRequests'), where('campusId', '==', campusId)),
    (snap) => {
      verifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as VerificationRequest);
      emit();
    },
    (err) => console.warn('Admin verifications listener error:', err.message),
  );
  const u2 = onSnapshot(
    query(collection(db, 'disputes'), where('campusId', '==', campusId)),
    (snap) => {
      disputes = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Dispute);
      emit();
    },
    (err) => console.warn('Admin disputes listener error:', err.message),
  );
  const u3 = onSnapshot(
    query(collection(db, 'users'), where('campusId', '==', campusId)),
    (snap) => {
      users = snap.docs.map((d) => d.data() as UserProfile);
      emit();
    },
    (err) => console.warn('Admin users listener error:', err.message),
  );
  const u4 = onSnapshot(
    query(collection(db, 'monthlyRewardCounters'), where('campusId', '==', campusId)),
    (snap) => {
      counters = snap.docs.map((d) => d.data() as MonthlyRewardCounter);
      emit();
    },
    (err) => console.warn('Admin monthly counters listener error:', err.message),
  );

  return () => {
    u1();
    u2();
    u3();
    u4();
  };
}

// ───────────────────────────── Mutations & Atomic Transactions ─────────────────────────────

export async function createSimulatedOrder(
  user: UserProfile,
  campus: CampusConfig,
): Promise<Order> {
  const sample = pickNextSampleRestaurant();
  const now = new Date().toISOString();
  const pickup = campus.pickupPoints[0];
  const order: Order = {
    orderId: generateOrderId(),
    customerId: user.uid,
    campusId: campus.id,
    restaurantName: sample.name,
    itemSummary: sample.items,
    prepaidAmount: sample.amount,
    etaMinutes: sample.eta,
    pickupPointId: pickup.id,
    pickupPointLabel: pickup.label,
    collectionMode: null,
    bountyId: null,
    status: 'confirmed',
    createdAt: now,
    updatedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      d.orders[order.orderId] = order;
      if (d.users[user.uid]) d.users[user.uid].totalOrders += 1;
    });
    return order;
  }

  await setDoc(doc(db, 'orders', order.orderId), order);
  return order;
}

export async function chooseSelfCollection(orderId: string): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.orders[orderId]) {
        d.orders[orderId].collectionMode = 'self';
        d.orders[orderId].updatedAt = now;
      }
    });
    return;
  }
  await updateDoc(doc(db, 'orders', orderId), {
    collectionMode: 'self',
    updatedAt: now,
  });
}

export async function publishBounty(params: {
  order: Order;
  user: UserProfile;
  pickupPoint: CampusLocationNode;
  handoverLocation: CampusLocationNode;
  instructions: string;
  quickChips: string[];
  rules: RewardRulesConfig;
  approxWeightKg?: number;
}): Promise<Bounty> {
  const {
    order,
    user,
    pickupPoint,
    handoverLocation,
    instructions,
    quickChips,
    rules,
    approxWeightKg,
  } = params;
  const now = new Date().toISOString();
  const reward = calculateBountyReward(order.prepaidAmount, order.itemSummary, rules, approxWeightKg);
  const bountyId = `BNT-${order.orderId.replace('SWG', '')}`;
  const pickupOtp = generateOtp();

  const bounty: Bounty = {
    bountyId,
    orderId: order.orderId,
    campusId: order.campusId,
    customerId: user.uid,
    customerName: user.displayName,
    restaurantName: order.restaurantName,
    itemSummary: order.itemSummary,
    prepaidAmount: order.prepaidAmount,
    slabId: reward.slab.id,
    rewardAmount: reward.totalReward,
    customerFee: 0,
    sponsoredBy: 'swiggy',
    pickupPoint,
    handoverLocation,
    instructions: instructions.trim() || 'Call on arrival.',
    quickChips,
    status: 'open',
    selectedCollectorId: null,
    selectedCollectorSnapshot: null,
    applicationCount: 0,
    pickupOtpVerified: false,
    rewardCredited: false,
    statusTimeline: [{ status: 'open', at: now, byUid: user.uid }],
    createdAt: now,
    // Expires at food arrival ETA so last-5-minute cutoff warns the customer clearly
    expiresAt: new Date(Date.now() + Math.max(10, order.etaMinutes) * 60 * 1000).toISOString(),
    updatedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      d.bounties[bountyId] = bounty;
      d.bountySecrets[bountyId] = {
        bountyId,
        pickupOtp,
        customerId: user.uid,
        selectedCollectorId: null,
        attempts: 0,
        verified: false,
      };
      d.applications[bountyId] = [];
      if (d.orders[order.orderId]) {
        d.orders[order.orderId].collectionMode = 'bounty';
        d.orders[order.orderId].bountyId = bountyId;
        d.orders[order.orderId].status = 'bounty_open';
        d.orders[order.orderId].updatedAt = now;
      }
      d.notifications.unshift({
        id: `n-${Date.now()}`,
        recipientUid: user.uid,
        title: `Bounty published (${order.orderId})`,
        body: `Verified students can now apply to collect from ${pickupPoint.label} → ${handoverLocation.label}.`,
        type: 'status',
        bountyId,
        read: false,
        createdAt: now,
      });
    });
    return bounty;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'bounties', bountyId), bounty);
  batch.set(doc(db, 'bountySecrets', bountyId), {
    bountyId,
    pickupOtp,
    customerId: user.uid,
    selectedCollectorId: null,
    attempts: 0,
    verified: false,
  });
  batch.update(doc(db, 'orders', order.orderId), {
    collectionMode: 'bounty',
    bountyId,
    status: 'bounty_open',
    updatedAt: now,
  });
  await batch.commit();
  return bounty;
}

export async function applyForBounty(params: {
  bounty: Bounty;
  collector: UserProfile;
  etaMinutes: number;
  note: string;
}): Promise<void> {
  const { bounty, collector, etaMinutes, note } = params;
  if (collector.uid === bounty.customerId) {
    throw new Error('You cannot apply to collect your own order.');
  }
  if (collector.isBlocked) {
    throw new Error('Your account has been blocked from collecting orders by Swiggy Admin.');
  }
  if (collector.verifiedStatus !== 'verified') {
    throw new Error('Complete student verification before applying as a collector.');
  }
  const now = new Date().toISOString();
  const app: BountyApplication = {
    collectorId: collector.uid,
    bountyId: bounty.bountyId,
    campusId: bounty.campusId,
    collectorSnapshot: {
      uid: collector.uid,
      name: collector.displayName,
      ratingAvg: collector.ratingAvg,
      ratingCount: collector.ratingCount,
      reliabilityScore: collector.reliabilityScore,
      completedAsCollector: collector.completedAsCollector,
      hostelBlock: collector.hostelBlock,
    },
    etaMinutes,
    note: note.trim() || 'Heading past the gate shortly!',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const monthKey = getCurrentMonthKey();
      const counter = d.monthlyCounters[`${collector.uid}_${monthKey}`];
      if (counter && counter.rewardedCount >= d.rewardRules.monthlyRewardCap) {
        throw new Error(
          `Monthly reward limit reached (${counter.rewardedCount}/${d.rewardRules.monthlyRewardCap}).`,
        );
      }
      const list = d.applications[bounty.bountyId] ?? [];
      if (list.some((x) => x.collectorId === collector.uid)) {
        throw new Error('You have already applied for this bounty.');
      }
      list.push(app);
      d.applications[bounty.bountyId] = list;
      d.bounties[bounty.bountyId].applicationCount = list.length;
      d.bounties[bounty.bountyId].updatedAt = now;
      d.notifications.unshift({
        id: `n-${Date.now()}`,
        recipientUid: bounty.customerId,
        title: `New applicant for ${bounty.orderId}`,
        body: `${collector.displayName} offered to collect in ~${etaMinutes} mins.`,
        type: 'application',
        bountyId: bounty.bountyId,
        read: false,
        createdAt: now,
      });
    });
    return;
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<
      { bountyId: string; etaMinutes: number; note: string },
      { ok: boolean }
    >(functions, 'applyForBounty');
    await fn({ bountyId: bounty.bountyId, etaMinutes, note });
    return;
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bounty.bountyId);
    const appRef = doc(firestore, 'bounties', bounty.bountyId, 'applications', collector.uid);
    const monthKey = getCurrentMonthKey();
    const counterRef = doc(firestore, 'monthlyRewardCounters', `${collector.uid}_${monthKey}`);

    const [bSnap, aSnap, cSnap] = await Promise.all([
      tx.get(bountyRef),
      tx.get(appRef),
      tx.get(counterRef),
    ]);
    if (!bSnap.exists()) throw new Error('Bounty no longer exists.');
    const bData = bSnap.data() as Bounty;
    if (bData.status !== 'open') throw new Error('This bounty is no longer accepting applicants.');
    if (aSnap.exists()) throw new Error('You have already applied for this bounty.');
    if (cSnap.exists()) {
      const cData = cSnap.data() as MonthlyRewardCounter;
      if (cData.rewardedCount >= cData.capLimit) {
        throw new Error(`Monthly reward cap reached (${cData.rewardedCount}/${cData.capLimit}).`);
      }
    }
    tx.set(appRef, app);
    tx.update(bountyRef, {
      applicationCount: (bData.applicationCount ?? 0) + 1,
      updatedAt: now,
    });
  });
}

export async function selectCollectorAtomically(
  bountyId: string,
  collectorId: string,
  customerUid: string,
): Promise<void> {
  const now = new Date().toISOString();

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const bounty = d.bounties[bountyId];
      if (!bounty) throw new Error('Bounty not found.');
      if (bounty.customerId !== customerUid) throw new Error('Only the order owner can select.');
      if (bounty.status !== 'open') {
        throw new Error('A collector has already been selected for this bounty.');
      }
      const apps = d.applications[bountyId] ?? [];
      const chosen = apps.find((a) => a.collectorId === collectorId);
      if (!chosen) throw new Error('Selected applicant not found.');

      bounty.status = 'assigned';
      bounty.selectedCollectorId = collectorId;
      bounty.selectedCollectorSnapshot = chosen.collectorSnapshot;
      bounty.updatedAt = now;
      bounty.statusTimeline.push({ status: 'assigned', at: now, byUid: customerUid });

      if (d.bountySecrets[bountyId]) {
        d.bountySecrets[bountyId].selectedCollectorId = collectorId;
      }

      d.applications[bountyId] = apps.map((a) => ({
        ...a,
        status: a.collectorId === collectorId ? 'accepted' : 'expired',
        updatedAt: now,
      }));

      d.notifications.unshift({
        id: `n-${Date.now()}-sel`,
        recipientUid: collectorId,
        title: `You’ve been selected for ${bounty.orderId}!`,
        body: `Pick up from ${bounty.pickupPoint.label} and deliver to ${bounty.handoverLocation.label}.`,
        type: 'selection',
        bountyId,
        read: false,
        createdAt: now,
      });
    });
    return;
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<{ bountyId: string; collectorId: string }, { ok: boolean }>(
      functions,
      'selectCollector',
    );
    await fn({ bountyId, collectorId });
    return;
  }

  const firestore = db;
  const appsSnap = await getDocs(collection(firestore, 'bounties', bountyId, 'applications'));
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const chosenRef = doc(firestore, 'bounties', bountyId, 'applications', collectorId);
    const secretRef = doc(firestore, 'bountySecrets', bountyId);
    const [bSnap, cSnap] = await Promise.all([tx.get(bountyRef), tx.get(chosenRef)]);

    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    if (bounty.customerId !== customerUid) throw new Error('Only the customer can select.');
    if (bounty.status !== 'open') {
      throw new Error('This bounty has already been assigned to another collector.');
    }
    if (!cSnap.exists()) throw new Error('Applicant no longer exists.');
    const chosen = cSnap.data() as BountyApplication;

    tx.update(bountyRef, {
      status: 'assigned',
      selectedCollectorId: collectorId,
      selectedCollectorSnapshot: chosen.collectorSnapshot,
      statusTimeline: [...bounty.statusTimeline, { status: 'assigned', at: now, byUid: customerUid }],
      updatedAt: now,
    });
    tx.update(secretRef, { selectedCollectorId: collectorId });
    appsSnap.docs.forEach((appDoc) => {
      const appData = appDoc.data() as BountyApplication;
      if (appData.status !== 'pending') return;
      tx.update(appDoc.ref, {
        status: appDoc.id === collectorId ? 'accepted' : 'expired',
        updatedAt: now,
      });
    });
  });
}

export async function releaseBountyByCollector(
  bountyId: string,
  collector: UserProfile,
  reason: string,
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Please provide a short reason so the customer understands why you cancelled.');
  }
  const now = new Date().toISOString();

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const bounty = d.bounties[bountyId];
      if (!bounty) throw new Error('Bounty not found.');
      if (bounty.selectedCollectorId !== collector.uid) {
        throw new Error('Only the assigned collector can cancel this pickup.');
      }
      if (!['assigned', 'heading_to_pickup'].includes(bounty.status)) {
        throw new Error('Pickup can only be cancelled before the order is collected.');
      }

      bounty.status = 'open';
      bounty.selectedCollectorId = null;
      bounty.selectedCollectorSnapshot = null;
      bounty.lastCancelReason = cleanReason;
      bounty.lastCancelledByName = collector.displayName;
      bounty.lastCancelledAt = now;
      bounty.updatedAt = now;
      bounty.statusTimeline.push({ status: 'open', at: now, byUid: collector.uid });

      if (d.bountySecrets[bountyId]) {
        d.bountySecrets[bountyId].selectedCollectorId = null;
      }

      const apps = d.applications[bountyId] ?? [];
      d.applications[bountyId] = apps.map((a) =>
        a.collectorId === collector.uid
          ? { ...a, status: 'withdrawn', updatedAt: now }
          : a,
      );

      d.notifications.unshift({
        id: `n-${Date.now()}-cancel`,
        recipientUid: bounty.customerId,
        title: `${collector.displayName} cancelled ${bounty.orderId}`,
        body: `Reason: "${cleanReason}". Your bounty is open again for other collectors.`,
        type: 'status',
        bountyId,
        read: false,
        createdAt: now,
      });
    });
    return;
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<{ bountyId: string; reason: string }, { ok: boolean }>(
      functions,
      'releaseBounty',
    );
    await fn({ bountyId, reason: cleanReason });
    return;
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const appRef = doc(firestore, 'bounties', bountyId, 'applications', collector.uid);
    const secretRef = doc(firestore, 'bountySecrets', bountyId);
    const [bSnap, aSnap] = await Promise.all([tx.get(bountyRef), tx.get(appRef)]);

    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    if (bounty.selectedCollectorId !== collector.uid) {
      throw new Error('Only the assigned collector can cancel this pickup.');
    }
    if (!['assigned', 'heading_to_pickup'].includes(bounty.status)) {
      throw new Error('Pickup can only be cancelled before collecting the order.');
    }

    tx.update(bountyRef, {
      status: 'open',
      selectedCollectorId: null,
      selectedCollectorSnapshot: null,
      lastCancelReason: cleanReason,
      lastCancelledByName: collector.displayName,
      lastCancelledAt: now,
      statusTimeline: [...bounty.statusTimeline, { status: 'open', at: now, byUid: collector.uid }],
      updatedAt: now,
    });
    tx.update(secretRef, { selectedCollectorId: null });
    if (aSnap.exists()) {
      tx.update(appRef, { status: 'withdrawn', updatedAt: now });
    }
  });
}

export async function verifyPickupOtp(
  bountyId: string,
  enteredOtp: string,
  collectorUid: string,
): Promise<boolean> {
  const cleanOtp = enteredOtp.trim();
  const now = new Date().toISOString();

  if (!isFirebaseConfigured || !db) {
    let matched = false;
    updateDemoState((d) => {
      const secret = d.bountySecrets[bountyId];
      const bounty = d.bounties[bountyId];
      if (!secret || !bounty) throw new Error('Pickup OTP record not found.');
      if (secret.pickupOtp !== cleanOtp) {
        secret.attempts += 1;
        return;
      }
      matched = true;
      secret.verified = true;
      bounty.pickupOtpVerified = true;
      bounty.status = 'collected';
      bounty.updatedAt = now;
      bounty.statusTimeline.push({ status: 'collected', at: now, byUid: collectorUid });
      if (d.orders[bounty.orderId]) {
        d.orders[bounty.orderId].status = 'picked_up';
        d.orders[bounty.orderId].updatedAt = now;
      }
      d.notifications.unshift({
        id: `n-${Date.now()}-otp`,
        recipientUid: bounty.customerId,
        title: `Order ${bounty.orderId} collected!`,
        body: `${bounty.selectedCollectorSnapshot?.name ?? 'Collector'} verified the Pickup OTP at ${bounty.pickupPoint.label}.`,
        type: 'status',
        bountyId,
        read: false,
        createdAt: now,
      });
    });
    return matched;
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<
      { bountyId: string; enteredOtp: string },
      { ok: boolean; verified: boolean }
    >(functions, 'verifyPickupOtp');
    const res = await fn({ bountyId, enteredOtp: cleanOtp });
    return res.data.verified;
  }

  // On Firebase Spark (free) plan, Firestore Security Rules verify the submitted 4-digit OTP
  // server-side against bountySecrets/{bountyId}.pickupOtp WITHOUT letting the collector read
  // the secret! Wrong OTP is rejected with permission-denied; right OTP immediately marks collected.
  if (!/^\d{4}$/.test(cleanOtp)) {
    throw new Error('Please enter a valid 4-digit Pickup OTP.');
  }
  const firestore = db;
  const bountyRef = doc(firestore, 'bounties', bountyId);
  const bSnap = await getDoc(bountyRef);
  if (!bSnap.exists()) throw new Error('Bounty not found.');
  const bounty = bSnap.data() as Bounty;
  try {
    await updateDoc(bountyRef, {
      collectorSubmittedOtp: cleanOtp,
      pickupOtpVerified: true,
      status: 'collected',
      statusTimeline: [...bounty.statusTimeline, { status: 'collected', at: now, byUid: collectorUid }],
      updatedAt: now,
    });
    return true;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = (err as Error)?.message ?? '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      return false;
    }
    throw err;
  }
}

export async function confirmPickupByCustomer(
  bountyId: string,
  customerUid: string,
): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const b = d.bounties[bountyId];
      if (!b) throw new Error('Bounty not found.');
      if (b.customerId !== customerUid) throw new Error('Only the order owner can confirm pickup.');
      b.pickupOtpVerified = true;
      b.status = 'collected';
      b.updatedAt = now;
      b.statusTimeline.push({ status: 'collected', at: now, byUid: customerUid });
      if (d.bountySecrets[bountyId]) d.bountySecrets[bountyId].verified = true;
    });
    return;
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const bSnap = await tx.get(bountyRef);
    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    if (bounty.customerId !== customerUid) {
      throw new Error('Only the order owner can confirm pickup.');
    }
    if (!['assigned', 'heading_to_pickup'].includes(bounty.status)) {
      throw new Error('Pickup has already been confirmed.');
    }
    tx.update(bountyRef, {
      pickupOtpVerified: true,
      status: 'collected',
      statusTimeline: [...bounty.statusTimeline, { status: 'collected', at: now, byUid: customerUid }],
      updatedAt: now,
    });
  });
}

export async function advanceBountyStatus(
  bountyId: string,
  nextStatus: BountyStatus,
  actorUid: string,
): Promise<{ rewardCredited?: number }> {
  const now = new Date().toISOString();
  const monthKey = getCurrentMonthKey();

  if (!isFirebaseConfigured || !db) {
    let rewardCredited = 0;
    updateDemoState((d) => {
      const bounty = d.bounties[bountyId];
      if (!bounty) throw new Error('Bounty not found.');
      if (nextStatus === 'collected' && !bounty.pickupOtpVerified) {
        throw new Error('Enter and verify the Pickup OTP first.');
      }

      bounty.status = nextStatus;
      bounty.updatedAt = now;
      bounty.statusTimeline.push({ status: nextStatus, at: now, byUid: actorUid });

      if (nextStatus === 'delivered' && !bounty.rewardCredited && bounty.selectedCollectorId) {
        bounty.deliveredAt = now;
        const collectorUid = bounty.selectedCollectorId;
        const counterKey = `${collectorUid}_${monthKey}`;
        const counter: MonthlyRewardCounter = d.monthlyCounters[counterKey] ?? {
          id: counterKey,
          uid: collectorUid,
          monthKey,
          campusId: bounty.campusId,
          rewardedCount: 0,
          capLimit: d.rewardRules.monthlyRewardCap,
          bountyIds: [],
          updatedAt: now,
        };

        if (counter.rewardedCount < d.rewardRules.monthlyRewardCap) {
          bounty.rewardCredited = true;
          rewardCredited = bounty.rewardAmount;
          counter.rewardedCount += 1;
          counter.capLimit = d.rewardRules.monthlyRewardCap;
          counter.bountyIds.push(bountyId);
          counter.updatedAt = now;
          d.monthlyCounters[counterKey] = counter;

          const wallet: WalletSummary = d.wallets[collectorUid] ?? {
            uid: collectorUid,
            availableBalance: 0,
            totalEarned: 0,
            totalRedeemed: 0,
            expiringSoonAmount: 0,
            nextExpiryDays: null,
            pendingRedemption: 0,
            updatedAt: now,
          };
          wallet.availableBalance += bounty.rewardAmount;
          wallet.totalEarned += bounty.rewardAmount;
          wallet.updatedAt = now;
          d.wallets[collectorUid] = wallet;

          const expiryDate = new Date(
            Date.now() + d.rewardRules.expiryDays * 86_400_000,
          ).toISOString();
          d.walletTransactions.unshift({
            txId: `credit_${bountyId}`,
            uid: collectorUid,
            type: 'credit_bounty',
            amount: bounty.rewardAmount,
            remainingAmount: bounty.rewardAmount,
            bountyId,
            orderId: bounty.orderId,
            description: `Cashback · ${bounty.restaurantName} (${bounty.handoverLocation.label})`,
            status: 'completed',
            expiresAt: expiryDate,
            createdAt: now,
          });
        }

        if (d.users[collectorUid]) d.users[collectorUid].completedAsCollector += 1;
        if (d.users[bounty.customerId]) d.users[bounty.customerId].completedAsCustomer += 1;
        if (d.orders[bounty.orderId]) {
          d.orders[bounty.orderId].status = 'delivered';
          d.orders[bounty.orderId].updatedAt = now;
        }
        d.notifications.unshift({
          id: `n-${Date.now()}-del`,
          recipientUid: bounty.customerId,
          title: `Order ${bounty.orderId} delivered!`,
          body: `Handed over at ${bounty.handoverLocation.label}. Thanks for using Bounty Hunt!`,
          type: 'status',
          bountyId,
          read: false,
          createdAt: now,
        });
      }
    });
    return { rewardCredited };
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<
      { bountyId: string; nextStatus: BountyStatus },
      { ok: boolean; rewardCredited?: number }
    >(functions, 'advanceBountyStatus');
    const res = await fn({ bountyId, nextStatus });
    return { rewardCredited: res.data.rewardCredited ?? 0 };
  }

  if (nextStatus === 'collected') {
    throw new Error(
      'Enter the 4-digit Pickup OTP first so the Customer can verify and mark the order collected.',
    );
  }
  if (nextStatus === 'delivered') {
    throw new Error(
      'Hand over the sealed order and ask the Customer to tap "Confirm Order Received" on their screen.',
    );
  }

  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const bSnap = await tx.get(bountyRef);
    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    tx.update(bountyRef, {
      status: nextStatus,
      statusTimeline: [...bounty.statusTimeline, { status: nextStatus, at: now, byUid: actorUid }],
      updatedAt: now,
    });
  });

  return { rewardCredited: 0 };
}

export async function applyWalletRedemption(
  uid: string,
  amount: number,
  cartValue: number,
  maxPercent = 20,
): Promise<void> {
  const maxAllowed = Math.floor((cartValue * maxPercent) / 100);
  if (amount <= 0 || amount > maxAllowed) {
    throw new Error(`Redemption must be between ₹1 and ₹${maxAllowed} (${maxPercent}% cap).`);
  }
  const now = new Date().toISOString();

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const w = d.wallets[uid];
      if (!w || w.availableBalance < amount) throw new Error('Insufficient wallet balance.');
      w.availableBalance -= amount;
      w.totalRedeemed += amount;
      w.pendingRedemption += amount;
      w.updatedAt = now;
      d.walletTransactions.unshift({
        txId: `debit_${Date.now()}`,
        uid,
        type: 'debit_redemption',
        amount: -amount,
        remainingAmount: 0,
        bountyId: null,
        orderId: 'NEXT-ORDER',
        description: `Reserved for next Swiggy order (₹${cartValue} cart · ${maxPercent}% cap)`,
        status: 'applied_to_next_order',
        expiresAt: null,
        createdAt: now,
      });
    });
    return;
  }

  if (useCloudFunctions && functions) {
    const fn = httpsCallable<{ amount: number; eligibleCartValue: number }, { ok: boolean }>(
      functions,
      'redeemWalletCredit',
    );
    await fn({ amount, eligibleCartValue: cartValue });
    return;
  }

  // On Firebase Spark free prototype, keep authoritative wallet docs locked and confirm reservation UI-only.
  return;
}

export async function markNotificationRead(id: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const n = d.notifications.find((x) => x.id === id);
      if (n) n.read = true;
    });
    return;
  }
  await updateDoc(doc(db, 'notifications', id), { read: true });
}

export async function updateActiveMode(uid: string, mode: ActiveMode): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.users[uid]) d.users[uid].activeMode = mode;
    });
    return;
  }
  await updateDoc(doc(db, 'users', uid), { activeMode: mode, updatedAt: new Date().toISOString() });
}

// ───────────────────────────── Admin Actions ─────────────────────────────

export async function reviewVerificationRequest(
  requestId: string,
  targetUid: string,
  decision: 'approved' | 'rejected',
  adminUid: string,
): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const req = d.verificationRequests.find((r) => r.id === requestId);
      if (req) {
        req.status = decision;
        req.reviewedBy = adminUid;
        req.reviewedAt = now;
      }
      if (d.users[targetUid]) {
        d.users[targetUid].verifiedStatus = decision === 'approved' ? 'verified' : 'rejected';
        d.users[targetUid].updatedAt = now;
      }
    });
    return;
  }
  if (useCloudFunctions && functions) {
    const fn = httpsCallable(functions, 'adminReviewVerification');
    await fn({ requestId, targetUid, decision });
    return;
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'verificationRequests', requestId), {
    status: decision,
    reviewedBy: adminUid,
    reviewedAt: now,
  });
  batch.update(doc(db, 'users', targetUid), {
    verifiedStatus: decision === 'approved' ? 'verified' : 'rejected',
    updatedAt: now,
  });
  batch.update(doc(db, 'users_public', targetUid), {
    verifiedStatus: decision === 'approved' ? 'verified' : 'rejected',
    updatedAt: now,
  });
  await batch.commit();
}

export async function resolveDispute(
  disputeId: string,
  resolutionNote: string,
): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const dsp = d.disputes.find((x) => x.id === disputeId);
      if (dsp) {
        dsp.status = 'resolved';
        dsp.resolutionNote = resolutionNote;
        dsp.resolvedAt = now;
      }
    });
    return;
  }
  if (useCloudFunctions && functions) {
    const fn = httpsCallable(functions, 'adminResolveDispute');
    await fn({ disputeId, resolutionNote });
    return;
  }
  await updateDoc(doc(db, 'disputes', disputeId), {
    status: 'resolved',
    resolutionNote,
    resolvedAt: now,
  });
}

export async function cancelBountyByCustomer(
  bountyId: string,
  customerUid: string,
): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      const b = d.bounties[bountyId];
      if (!b || b.customerId !== customerUid) throw new Error('Only the order owner can cancel.');
      b.status = 'cancelled';
      b.updatedAt = now;
      b.statusTimeline.push({ status: 'cancelled', at: now, byUid: customerUid });
      if (d.orders[b.orderId]) {
        d.orders[b.orderId].collectionMode = 'self';
        d.orders[b.orderId].updatedAt = now;
      }
      const apps = d.applications[bountyId] ?? [];
      d.applications[bountyId] = apps.map((a) =>
        a.status === 'pending' ? { ...a, status: 'expired', updatedAt: now } : a,
      );
    });
    return;
  }
  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const bSnap = await tx.get(bountyRef);
    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    if (bounty.customerId !== customerUid) throw new Error('Only the owner can cancel.');
    if (bounty.status !== 'open') throw new Error('Only open bounties can be cancelled.');
    tx.update(bountyRef, {
      status: 'cancelled',
      statusTimeline: [...bounty.statusTimeline, { status: 'cancelled', at: now, byUid: customerUid }],
      updatedAt: now,
    });
  });
}

export async function updateCollectorLocationStatus(
  bountyId: string,
  isOn: boolean,
  reachedGate?: boolean,
): Promise<void> {
  const now = new Date().toISOString();
  const payload = {
    collectorLocationOn: isOn,
    collectorLocationUpdatedAt: now,
    ...(typeof reachedGate === 'boolean' ? { collectorReachedGate: reachedGate } : {}),
    updatedAt: now,
  };
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.bounties[bountyId]) {
        Object.assign(d.bounties[bountyId], payload);
      }
    });
    return;
  }
  await updateDoc(doc(db, 'bounties', bountyId), payload);
}

export async function sharePickupOtpWithCollector(bountyId: string): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.bounties[bountyId]) {
        d.bounties[bountyId].otpSharedByCustomer = true;
        d.bounties[bountyId].updatedAt = now;
      }
    });
    return;
  }
  await updateDoc(doc(db, 'bounties', bountyId), {
    otpSharedByCustomer: true,
    updatedAt: now,
  });
}

export async function savePackageProofPhoto(
  bountyId: string,
  kind: 'pickup' | 'handover',
  dataUrl: string,
): Promise<void> {
  const now = new Date().toISOString();
  const field = kind === 'pickup' ? 'pickupPhotoUrl' : 'handoverPhotoUrl';
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.bounties[bountyId]) {
        d.bounties[bountyId][field] = dataUrl;
        d.bounties[bountyId].updatedAt = now;
      }
    });
    return;
  }
  await updateDoc(doc(db, 'bounties', bountyId), {
    [field]: dataUrl,
    updatedAt: now,
  });
}

export async function confirmReceiptAndRate(params: {
  bountyId: string;
  customerUid: string;
  rating: number;
  wasLate: boolean;
  comment: string;
}): Promise<{ rewardCredited: number }> {
  const { bountyId, customerUid, rating, wasLate, comment } = params;
  const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
  const effectiveRating = wasLate ? Math.max(1, safeRating - 1) : safeRating;
  const now = new Date().toISOString();
  const monthKey = getCurrentMonthKey();

  if (!isFirebaseConfigured || !db) {
    let rewardCredited = 0;
    updateDemoState((d) => {
      const b = d.bounties[bountyId];
      if (!b) throw new Error('Bounty not found.');
      if (b.customerId !== customerUid) throw new Error('Only the order owner can confirm receipt.');

      b.customerConfirmed = true;
      b.customerRatingGiven = effectiveRating;
      b.collectorWasLate = wasLate;
      b.ratingComment = comment.trim().slice(0, 240);
      b.status = 'delivered';
      b.deliveredAt = b.deliveredAt ?? now;
      b.updatedAt = now;
      b.statusTimeline.push({ status: 'delivered', at: now, byUid: customerUid });

      const collectorUid = b.selectedCollectorId;
      if (collectorUid) {
        const u = d.users[collectorUid];
        if (u) {
          const prevTotal = u.ratingAvg * u.ratingCount;
          u.ratingCount += 1;
          u.ratingAvg = Number(((prevTotal + effectiveRating) / u.ratingCount).toFixed(2));
          if (wasLate) {
            u.reliabilityScore = Math.max(40, u.reliabilityScore - 4);
          }
          u.completedAsCollector += 1;
        }
        if (!b.rewardCredited) {
          const counterKey = `${collectorUid}_${monthKey}`;
          const cap = d.rewardRules.monthlyRewardCap;
          const slab = findRewardSlab(b.prepaidAmount, d.rewardRules);
          const rewardAmount = b.rewardAmount || slab.rewardAmount;
          const counter: MonthlyRewardCounter = d.monthlyCounters[counterKey] ?? {
            id: counterKey,
            uid: collectorUid,
            monthKey,
            campusId: b.campusId,
            rewardedCount: 0,
            capLimit: cap,
            bountyIds: [],
            updatedAt: now,
          };
          if (counter.rewardedCount < cap) {
            b.rewardCredited = true;
            rewardCredited = rewardAmount;
            counter.rewardedCount += 1;
            counter.capLimit = cap;
            counter.bountyIds.push(bountyId);
            counter.updatedAt = now;
            d.monthlyCounters[counterKey] = counter;

            const w: WalletSummary = d.wallets[collectorUid] ?? {
              uid: collectorUid,
              availableBalance: 0,
              totalEarned: 0,
              totalRedeemed: 0,
              expiringSoonAmount: 0,
              nextExpiryDays: null,
              pendingRedemption: 0,
              updatedAt: now,
            };
            w.availableBalance += rewardAmount;
            w.totalEarned += rewardAmount;
            w.updatedAt = now;
            d.wallets[collectorUid] = w;
            d.walletTransactions.unshift({
              txId: `credit_${bountyId}`,
              uid: collectorUid,
              type: 'credit_bounty',
              amount: rewardAmount,
              remainingAmount: rewardAmount,
              bountyId,
              orderId: b.orderId,
              description: `Cashback · ${b.restaurantName} (${effectiveRating}★${wasLate ? ' · late penalty' : ''})`,
              status: 'completed',
              expiresAt: new Date(Date.now() + d.rewardRules.expiryDays * 86_400_000).toISOString(),
              createdAt: now,
            });
          }
        }
      }
    });
    return { rewardCredited };
  }

  // Live Firebase Spark: Customer authoritatively confirms receipt & rating on the bounty doc.
  // Collector wallet/stats views derive earned rewards from customer-confirmed deliveries safely
  // without allowing direct client writes to locked wallets/counters collections.
  const firestore = db;
  let earnedReward = 0;
  await runTransaction(firestore, async (tx) => {
    const bountyRef = doc(firestore, 'bounties', bountyId);
    const bSnap = await tx.get(bountyRef);
    if (!bSnap.exists()) throw new Error('Bounty not found.');
    const bounty = bSnap.data() as Bounty;
    if (bounty.customerId !== customerUid) {
      throw new Error('Only the order owner can confirm receipt.');
    }
    if (bounty.status === 'delivered' && bounty.customerConfirmed) {
      return;
    }
    if (
      !['assigned', 'heading_to_pickup', 'collected', 'out_for_handover'].includes(bounty.status)
    ) {
      throw new Error('This bounty is not ready to confirm.');
    }
    earnedReward = bounty.rewardAmount;
    tx.update(bountyRef, {
      customerConfirmed: true,
      customerRatingGiven: effectiveRating,
      collectorWasLate: wasLate,
      ratingComment: comment.trim().slice(0, 240),
      status: 'delivered',
      deliveredAt: bounty.deliveredAt ?? now,
      statusTimeline: [...bounty.statusTimeline, { status: 'delivered', at: now, byUid: customerUid }],
      updatedAt: now,
    });
  });
  return { rewardCredited: earnedReward };
}

export async function reportMissingFood(params: {
  bounty: Bounty;
  customer: UserProfile;
  reason: string;
}): Promise<void> {
  const { bounty, customer, reason } = params;
  const cleanReason = reason.trim().slice(0, 800);
  if (cleanReason.length < 5) {
    throw new Error('Please describe what is missing (at least 5 characters).');
  }
  const now = new Date().toISOString();
  const id = `dsp-${Date.now()}`;
  const dispute: Dispute = {
    id,
    bountyId: bounty.bountyId,
    orderId: bounty.orderId,
    campusId: bounty.campusId,
    raisedByUid: customer.uid,
    raisedByName: customer.displayName,
    reason: cleanReason,
    status: 'open',
    createdAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      d.disputes.unshift(dispute);
      if (d.bounties[bounty.bountyId]) {
        d.bounties[bounty.bountyId].status = 'disputed';
        d.bounties[bounty.bountyId].updatedAt = now;
      }
    });
    return;
  }
  await setDoc(doc(db, 'disputes', id), dispute);
}

export async function toggleCollectorBlock(params: {
  targetUid: string;
  blocked: boolean;
  reason?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      if (d.users[params.targetUid]) {
        d.users[params.targetUid].isBlocked = params.blocked;
        d.users[params.targetUid].blockedReason = params.blocked
          ? params.reason ?? 'Blocked by Swiggy Admin after missing-item report.'
          : '';
        d.users[params.targetUid].updatedAt = now;
      }
    });
    return;
  }
  await updateDoc(doc(db, 'users', params.targetUid), {
    isBlocked: params.blocked,
    blockedReason: params.blocked
      ? params.reason ?? 'Blocked by Swiggy Admin after missing-item report.'
      : '',
    updatedAt: now,
  });
}

export async function updateRewardRules(
  slabs: RewardSlab[],
  monthlyRewardCap: number,
  maxRedemptionPercent: number,
  expiryDays: number,
  adminUid: string,
): Promise<void> {
  const safeSlabs = slabs
    .filter((s) => Number.isFinite(s.rewardAmount))
    .map((s) => {
      const rewardAmount = Math.max(5, Math.min(200, Math.round(s.rewardAmount)));
      return {
        ...s,
        rewardAmount,
        label: `₹${rewardAmount} Cashback`,
      };
    });
  const payload: RewardRulesConfig = {
    fixedRewardAmount: safeSlabs[1]?.rewardAmount ?? safeSlabs[0]?.rewardAmount ?? 25,
    slabs: safeSlabs,
    monthlyRewardCap,
    maxRedemptionPercent,
    expiryDays,
    cutoffMinutesBeforeArrival: 5,
    nonTransferable: true,
    noCashWithdrawal: true,
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid,
  };
  if (!isFirebaseConfigured || !db) {
    updateDemoState((d) => {
      d.rewardRules = payload;
    });
    return;
  }
  if (useCloudFunctions && functions) {
    const fn = httpsCallable(functions, 'adminUpdateRewardRules');
    await fn({ slabs: payload.slabs, monthlyRewardCap, maxRedemptionPercent, expiryDays });
    return;
  }
  await setDoc(doc(db, 'config', 'rewardRules'), payload);
}

export function resetLocalDemoData(): void {
  resetDemoState();
}
