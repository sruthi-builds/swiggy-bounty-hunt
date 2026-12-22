import { before, after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-swiggy-bounty-hunt';
const NOW = '2026-12-20T12:00:00.000Z';
const EXPIRES = '2026-12-20T13:00:00.000Z';

const PICKUP_NODE = {
  id: 'main-gate',
  label: 'Main Campus Gate',
  shortLabel: 'Main Gate',
  zone: 'gate',
  x: 12,
  y: 52,
  walkMins: 0,
  distanceMeters: 0,
};

const HANDOVER_NODE = {
  id: 'hostel-b',
  label: 'Hostel Block B',
  shortLabel: 'Hostel B',
  zone: 'hostel',
  x: 82,
  y: 36,
  walkMins: 6,
  distanceMeters: 490,
};

function makeUser(overrides = {}) {
  return {
    uid: 'cust-1',
    email: 'ananya@snuchennai.edu.in',
    displayName: 'Ananya Reddy',
    campusId: 'snuc',
    studentId: 'SNUC2024CS042',
    hostelBlock: 'Hostel Block B',
    phone: '+91 98401 22410',
    role: 'student',
    activeMode: 'customer',
    verifiedStatus: 'verified',
    ratingAvg: 0,
    ratingCount: 0,
    reliabilityScore: 100,
    totalOrders: 0,
    completedAsCollector: 0,
    completedAsCustomer: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makePublicUser(u) {
  return {
    uid: u.uid,
    campusId: u.campusId,
    displayName: u.displayName,
    hostelBlock: u.hostelBlock,
    verifiedStatus: u.verifiedStatus,
    ratingAvg: u.ratingAvg,
    ratingCount: u.ratingCount,
    reliabilityScore: u.reliabilityScore,
    completedAsCollector: u.completedAsCollector,
    updatedAt: u.updatedAt,
  };
}

let testEnv;

before(async () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(rulesPath, 'utf8'),
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const cust = makeUser();
    const coll = makeUser({
      uid: 'coll-1',
      email: 'arjun@snuchennai.edu.in',
      displayName: 'Arjun Karthik',
      studentId: 'SNUC2023AI019',
      hostelBlock: 'Hostel Block A',
      phone: '+91 98402 77812',
    });
    const admin = makeUser({
      uid: 'admin-1',
      email: 'admin@snuchennai.edu.in',
      displayName: 'Campus Admin',
      role: 'admin',
      studentId: 'SNUC-ADMIN',
    });

    await setDoc(doc(db, 'users/cust-1'), cust);
    await setDoc(doc(db, 'users_public/cust-1'), makePublicUser(cust));
    await setDoc(doc(db, 'users/coll-1'), coll);
    await setDoc(doc(db, 'users_public/coll-1'), makePublicUser(coll));
    await setDoc(doc(db, 'users/admin-1'), admin);
    await setDoc(doc(db, 'users_public/admin-1'), makePublicUser(admin));

    await setDoc(doc(db, 'config/rewardRules'), {
      slabs: [{ id: 'slab-2', minOrder: 300, maxOrder: 499, rewardAmount: 25, label: '₹25 Cashback' }],
      maxRedemptionPercent: 20,
      expiryDays: 30,
      monthlyRewardCap: 10,
      nonTransferable: true,
      noCashWithdrawal: true,
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'orders/SWG90001'), {
      orderId: 'SWG90001',
      customerId: 'cust-1',
      campusId: 'snuc',
      restaurantName: 'A2B',
      itemSummary: 'Dosa',
      prepaidAmount: 420,
      etaMinutes: 14,
      pickupPointId: 'main-gate',
      pickupPointLabel: 'Main Campus Gate',
      collectionMode: null,
      bountyId: null,
      status: 'confirmed',
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'bounties/BNT-ACTIVE'), {
      bountyId: 'BNT-ACTIVE',
      orderId: 'SWG90001',
      campusId: 'snuc',
      customerId: 'cust-1',
      customerName: 'Ananya Reddy',
      restaurantName: 'A2B',
      itemSummary: 'Dosa',
      prepaidAmount: 420,
      slabId: 'slab-2',
      rewardAmount: 25,
      customerFee: 0,
      sponsoredBy: 'swiggy',
      pickupPoint: PICKUP_NODE,
      handoverLocation: HANDOVER_NODE,
      instructions: 'Call on arrival',
      quickChips: ['Call on arrival'],
      status: 'heading_to_pickup',
      selectedCollectorId: 'coll-1',
      selectedCollectorSnapshot: {
        uid: 'coll-1',
        name: 'Arjun Karthik',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block A',
      },
      applicationCount: 1,
      pickupOtpVerified: false,
      rewardCredited: false,
      statusTimeline: [
        { status: 'open', at: NOW, byUid: 'cust-1' },
        { status: 'assigned', at: NOW, byUid: 'cust-1' },
        { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
      ],
      createdAt: NOW,
      expiresAt: EXPIRES,
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'bountySecrets/BNT-ACTIVE'), {
      bountyId: 'BNT-ACTIVE',
      pickupOtp: '4829',
      customerId: 'cust-1',
      selectedCollectorId: 'coll-1',
      attempts: 0,
      verified: false,
    });

    await setDoc(doc(db, 'bounties/BNT-ACTIVE/applications/coll-1'), {
      collectorId: 'coll-1',
      bountyId: 'BNT-ACTIVE',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'coll-1',
        name: 'Arjun Karthik',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block A',
      },
      etaMinutes: 6,
      note: 'On my way',
      status: 'accepted',
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'wallets/coll-1'), {
      uid: 'coll-1',
      availableBalance: 100,
      totalEarned: 100,
      totalRedeemed: 0,
      expiringSoonAmount: 0,
      nextExpiryDays: null,
      pendingRedemption: 0,
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'monthlyRewardCounters/coll-1_2026-12'), {
      id: 'coll-1_2026-12',
      uid: 'coll-1',
      monthKey: '2026-12',
      campusId: 'snuc',
      rewardedCount: 4,
      capLimit: 10,
      bountyIds: ['BNT-1'],
      updatedAt: NOW,
    });

    await setDoc(doc(db, 'verificationRequests/vr-1'), {
      id: 'vr-1',
      uid: 'cust-1',
      campusId: 'snuc',
      studentName: 'Ananya Reddy',
      email: 'ananya@snuchennai.edu.in',
      studentId: 'SNUC2024CS042',
      hostelBlock: 'Hostel Block B',
      idCardNote: 'Uploaded ID note',
      status: 'pending',
      createdAt: NOW,
    });
  });
});

describe('Swiggy Bounty Hunt — Firestore Security Rules', () => {
  it('blocks unauthenticated reads and writes on all protected collections', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'users/cust-1')));
    await assertFails(getDoc(doc(db, 'users_public/cust-1')));
    await assertFails(getDoc(doc(db, 'bounties/BNT-ACTIVE')));
    await assertFails(getDoc(doc(db, 'bountySecrets/BNT-ACTIVE')));
    await assertFails(getDoc(doc(db, 'wallets/coll-1')));
    await assertFails(setDoc(doc(db, 'wallets/anon'), { availableBalance: 500 }));
  });

  it('prevents students from reading another student private PII while allowing own & public profile reads', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    await assertSucceeds(getDoc(doc(collDb, 'users/coll-1')));
    await assertSucceeds(getDoc(doc(collDb, 'users_public/coll-1')));
    await assertSucceeds(getDoc(doc(collDb, 'users_public/cust-1')));
    await assertFails(getDoc(doc(collDb, 'users/cust-1')));
  });

  it('requires verified email token before auto-verifying campus email on signup', async () => {
    const unverifiedDb = testEnv
      .authenticatedContext('new-u1', { email: 'fake@snuchennai.edu.in', email_verified: false })
      .firestore();
    await assertFails(
      setDoc(
        doc(unverifiedDb, 'users/new-u1'),
        makeUser({ uid: 'new-u1', email: 'fake@snuchennai.edu.in', verifiedStatus: 'verified' }),
      ),
    );

    const verifiedDb = testEnv
      .authenticatedContext('new-u2', { email: 'real@snuchennai.edu.in', email_verified: true })
      .firestore();
    await assertSucceeds(
      setDoc(
        doc(verifiedDb, 'users/new-u2'),
        makeUser({ uid: 'new-u2', email: 'real@snuchennai.edu.in', verifiedStatus: 'verified' }),
      ),
    );
  });

  it('blocks students from creating, modifying, or forging wallets, transactions, or monthly counters', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    await assertFails(updateDoc(doc(collDb, 'wallets/coll-1'), { availableBalance: 9999 }));
    await assertFails(setDoc(doc(collDb, 'wallets/new-user'), { uid: 'new-user', availableBalance: 500 }));
    await assertFails(
      setDoc(doc(collDb, 'walletTransactions/credit_BNT-ACTIVE'), {
        txId: 'credit_BNT-ACTIVE',
        uid: 'coll-1',
        type: 'credit_bounty',
        amount: 500,
      }),
    );
    await assertFails(
      updateDoc(doc(collDb, 'monthlyRewardCounters/coll-1_2026-12'), { rewardedCount: 0 }),
    );
  });

  it('blocks collectors from reading pickupOtp secrets or marking OTP verified themselves', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    await assertFails(getDoc(doc(collDb, 'bountySecrets/BNT-ACTIVE')));
    await assertFails(updateDoc(doc(collDb, 'bountySecrets/BNT-ACTIVE'), { verified: true }));
    await assertFails(updateDoc(doc(collDb, 'bountySecrets/BNT-ACTIVE'), { attempts: 1 }));
    await assertFails(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        status: 'collected',
        pickupOtpVerified: true,
        statusTimeline: [
          { status: 'open', at: NOW, byUid: 'cust-1' },
          { status: 'assigned', at: NOW, byUid: 'cust-1' },
          { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
          { status: 'collected', at: NOW, byUid: 'coll-1' },
        ],
        updatedAt: NOW,
      }),
    );

    // Owner (customer) CAN read their own Pickup OTP
    const custDb = testEnv.authenticatedContext('cust-1').firestore();
    const secretSnap = await assertSucceeds(getDoc(doc(custDb, 'bountySecrets/BNT-ACTIVE')));
    assert.equal(secretSnap.data().pickupOtp, '4829');
  });

  it('blocks students from accessing admin operations or modifying reward rules', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    await assertFails(getDoc(doc(collDb, 'verificationRequests/vr-1')));
    await assertFails(updateDoc(doc(collDb, 'verificationRequests/vr-1'), { status: 'approved' }));
    await assertFails(updateDoc(doc(collDb, 'config/rewardRules'), { monthlyRewardCap: 99 }));

    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    await assertSucceeds(getDoc(doc(adminDb, 'verificationRequests/vr-1')));
    await assertSucceeds(getDoc(doc(adminDb, 'users/cust-1')));
  });

  it('allows valid verified students to create bounties, apply with truthful snapshot, and blocks spoofed stats', async () => {
    const custDb = testEnv.authenticatedContext('cust-1').firestore();
    const bBatch = writeBatch(custDb);
    bBatch.set(doc(custDb, 'bounties/BNT-90001'), {
      bountyId: 'BNT-90001',
      orderId: 'SWG90001',
      campusId: 'snuc',
      customerId: 'cust-1',
      customerName: 'Ananya Reddy',
      restaurantName: 'A2B',
      itemSummary: 'Dosa',
      prepaidAmount: 420,
      slabId: 'slab-2',
      rewardAmount: 25,
      customerFee: 0,
      sponsoredBy: 'swiggy',
      pickupPoint: PICKUP_NODE,
      handoverLocation: HANDOVER_NODE,
      instructions: 'Call on arrival',
      quickChips: ['Call on arrival'],
      status: 'open',
      selectedCollectorId: null,
      selectedCollectorSnapshot: null,
      applicationCount: 0,
      pickupOtpVerified: false,
      rewardCredited: false,
      statusTimeline: [{ status: 'open', at: NOW, byUid: 'cust-1' }],
      createdAt: NOW,
      expiresAt: EXPIRES,
      updatedAt: NOW,
    });
    bBatch.set(doc(custDb, 'bountySecrets/BNT-90001'), {
      bountyId: 'BNT-90001',
      pickupOtp: '1234',
      customerId: 'cust-1',
      selectedCollectorId: null,
      attempts: 0,
      verified: false,
    });
    await assertSucceeds(bBatch.commit());

    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    // Spoofed snapshot must fail
    const spoofBatch = writeBatch(collDb);
    spoofBatch.set(doc(collDb, 'bounties/BNT-90001/applications/coll-1'), {
      collectorId: 'coll-1',
      bountyId: 'BNT-90001',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'coll-1',
        name: 'Arjun Karthik',
        ratingAvg: 5,
        ratingCount: 99,
        reliabilityScore: 100,
        completedAsCollector: 999,
        hostelBlock: 'Hostel Block A',
      },
      etaMinutes: 5,
      note: 'Fake stats',
      status: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });
    spoofBatch.update(doc(collDb, 'bounties/BNT-90001'), {
      applicationCount: 1,
      updatedAt: NOW,
    });
    await assertFails(spoofBatch.commit());

    // Valid snapshot succeeds
    const validBatch = writeBatch(collDb);
    validBatch.set(doc(collDb, 'bounties/BNT-90001/applications/coll-1'), {
      collectorId: 'coll-1',
      bountyId: 'BNT-90001',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'coll-1',
        name: 'Arjun Karthik',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block A',
      },
      etaMinutes: 5,
      note: 'Near Main Gate',
      status: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });
    validBatch.update(doc(collDb, 'bounties/BNT-90001'), {
      applicationCount: 1,
      updatedAt: NOW,
    });
    await assertSucceeds(validBatch.commit());
  });

  it('supports collector collectionGroup("applications") query and nonexistent order get', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    const q = query(collectionGroup(collDb, 'applications'), where('collectorId', '==', 'coll-1'));
    const snap = await assertSucceeds(getDocs(q));
    assert.equal(snap.size, 1);

    // Nonexistent order get returns empty snapshot cleanly (no permission-denied)
    const custDb = testEnv.authenticatedContext('cust-1').firestore();
    const missing = await assertSucceeds(getDoc(doc(custDb, 'orders/DOES-NOT-EXIST')));
    assert.equal(missing.exists(), false);

    // Listing another user's orders is blocked
    const otherOrders = query(collection(collDb, 'orders'), where('customerId', '==', 'cust-1'));
    await assertFails(getDocs(otherOrders));
  });

  it('allows owner one-time studentId completion from PENDING-ID and locks it afterward', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(
        doc(db, 'users/pending-u1'),
        makeUser({ uid: 'pending-u1', email: 'h@snuchennai.edu.in', studentId: 'PENDING-ID' }),
      );
    });
    const uDb = testEnv.authenticatedContext('pending-u1').firestore();
    await assertSucceeds(
      updateDoc(doc(uDb, 'users/pending-u1'), {
        displayName: 'Hareeni S.',
        studentId: 'SNUC25110227',
        updatedAt: NOW,
      }),
    );
    // Changing again after real ID is set must fail
    await assertFails(
      updateDoc(doc(uDb, 'users/pending-u1'), {
        studentId: 'SNUC99999999',
        updatedAt: NOW,
      }),
    );
  });

  it('blocks customer self-pickup and allows assigned collector to cancel with reason so others can pick up', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const coll2 = makeUser({
        uid: 'coll-2',
        email: 'divya@snuchennai.edu.in',
        displayName: 'Divya S.',
        studentId: 'SNUC2024EC071',
        hostelBlock: 'Hostel Block C',
      });
      await setDoc(doc(db, 'users/coll-2'), coll2);
      await setDoc(doc(db, 'users_public/coll-2'), makePublicUser(coll2));
    });

    // Assigned collector cancels with a reason -> reopens bounty
    const coll1Db = testEnv.authenticatedContext('coll-1').firestore();
    const cancelBatch = writeBatch(coll1Db);
    cancelBatch.update(doc(coll1Db, 'bounties/BNT-ACTIVE'), {
      status: 'open',
      selectedCollectorId: null,
      selectedCollectorSnapshot: null,
      lastCancelReason: 'Stuck in lab right now',
      lastCancelledByName: 'Arjun Karthik',
      lastCancelledAt: NOW,
      statusTimeline: [
        { status: 'open', at: NOW, byUid: 'cust-1' },
        { status: 'assigned', at: NOW, byUid: 'cust-1' },
        { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
        { status: 'open', at: NOW, byUid: 'coll-1' },
      ],
      updatedAt: NOW,
    });
    cancelBatch.update(doc(coll1Db, 'bountySecrets/BNT-ACTIVE'), { selectedCollectorId: null });
    cancelBatch.update(doc(coll1Db, 'bounties/BNT-ACTIVE/applications/coll-1'), {
      status: 'withdrawn',
      updatedAt: NOW,
    });
    await assertSucceeds(cancelBatch.commit());

    // Customer who published CANNOT apply to pick up their own reopened bounty
    const custDb = testEnv.authenticatedContext('cust-1').firestore();
    const selfApply = writeBatch(custDb);
    selfApply.set(doc(custDb, 'bounties/BNT-ACTIVE/applications/cust-1'), {
      collectorId: 'cust-1',
      bountyId: 'BNT-ACTIVE',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'cust-1',
        name: 'Ananya Reddy',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block B',
      },
      etaMinutes: 2,
      note: 'Self pickup attempt',
      status: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });
    selfApply.update(doc(custDb, 'bounties/BNT-ACTIVE'), { applicationCount: 2, updatedAt: NOW });
    await assertFails(selfApply.commit());

    // Another collector CAN now apply to the reopened bounty
    const coll2Db = testEnv.authenticatedContext('coll-2').firestore();
    const otherApply = writeBatch(coll2Db);
    otherApply.set(doc(coll2Db, 'bounties/BNT-ACTIVE/applications/coll-2'), {
      collectorId: 'coll-2',
      bountyId: 'BNT-ACTIVE',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'coll-2',
        name: 'Divya S.',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block C',
      },
      etaMinutes: 5,
      note: 'Walking past Main Gate!',
      status: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });
    otherApply.update(doc(coll2Db, 'bounties/BNT-ACTIVE'), { applicationCount: 2, updatedAt: NOW });
    await assertSucceeds(otherApply.commit());
  });

  it('enforces final Bounty Hunt spec: collector live location, proof photos, OTP share gate, cancel cutoff, and admin block', async () => {
    const collDb = testEnv.authenticatedContext('coll-1').firestore();
    const custDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();

    // Collector toggles live location on and marks reached gate
    await assertSucceeds(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        collectorLocationOn: true,
        collectorLocationUpdatedAt: NOW,
        collectorReachedGate: true,
        updatedAt: NOW,
      }),
    );

    // Collector uploads pickup & handover sealed-package photos
    await assertSucceeds(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        pickupPhotoUrl: 'data:image/jpeg;base64,ZmFrZQ==',
        updatedAt: NOW,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        handoverPhotoUrl: 'data:image/jpeg;base64,ZmFrZTI=',
        updatedAt: NOW,
      }),
    );

    // Customer shares OTP only after checking live tracking (cannot be set by collector)
    await assertFails(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        otpSharedByCustomer: true,
        updatedAt: NOW,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(custDb, 'bounties/BNT-ACTIVE'), {
        otpSharedByCustomer: true,
        updatedAt: NOW,
      }),
    );

    // Student cannot block or unblock themselves
    await assertFails(
      updateDoc(doc(collDb, 'users/coll-1'), { isBlocked: true, updatedAt: NOW }),
    );

    // Admin blocks collector -> blocked collector cannot apply to open bounties
    await assertSucceeds(
      updateDoc(doc(adminDb, 'users/coll-1'), {
        isBlocked: true,
        blockedReason: 'Missing item report',
        updatedAt: NOW,
      }),
    );
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'bounties/BNT-OPEN2'), {
        bountyId: 'BNT-OPEN2',
        orderId: 'SWG90002',
        campusId: 'snuc',
        customerId: 'cust-1',
        customerName: 'Ananya Reddy',
        restaurantName: 'Dominos',
        itemSummary: 'Pizza',
        prepaidAmount: 350,
        slabId: 'fixed',
        rewardAmount: 25,
        customerFee: 0,
        sponsoredBy: 'swiggy',
        pickupPoint: PICKUP_NODE,
        handoverLocation: HANDOVER_NODE,
        instructions: 'Call on arrival',
        quickChips: ['Call on arrival'],
        status: 'open',
        selectedCollectorId: null,
        selectedCollectorSnapshot: null,
        applicationCount: 0,
        pickupOtpVerified: false,
        rewardCredited: false,
        statusTimeline: [{ status: 'open', at: NOW, byUid: 'cust-1' }],
        createdAt: NOW,
        expiresAt: EXPIRES,
        updatedAt: NOW,
      });
    });

    const blockedApply = writeBatch(collDb);
    blockedApply.set(doc(collDb, 'bounties/BNT-OPEN2/applications/coll-1'), {
      collectorId: 'coll-1',
      bountyId: 'BNT-OPEN2',
      campusId: 'snuc',
      collectorSnapshot: {
        uid: 'coll-1',
        name: 'Arjun Karthik',
        ratingAvg: 0,
        ratingCount: 0,
        reliabilityScore: 100,
        completedAsCollector: 0,
        hostelBlock: 'Hostel Block A',
      },
      etaMinutes: 5,
      note: 'Trying while blocked',
      status: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });
    blockedApply.update(doc(collDb, 'bounties/BNT-OPEN2'), {
      applicationCount: 1,
      updatedAt: NOW,
    });
    await assertFails(blockedApply.commit());

    // Customer can cancel open bounty (e.g., last 5-minute cutoff)
    await assertSucceeds(
      updateDoc(doc(custDb, 'bounties/BNT-OPEN2'), {
        status: 'cancelled',
        statusTimeline: [
          { status: 'open', at: NOW, byUid: 'cust-1' },
          { status: 'cancelled', at: NOW, byUid: 'cust-1' },
        ],
        updatedAt: NOW,
      }),
    );

    // Admin can save fixed reward rules without requiring multi-slab array
    await assertSucceeds(
      updateDoc(doc(adminDb, 'config/rewardRules'), {
        fixedRewardAmount: 30,
        cutoffMinutesBeforeArrival: 5,
        updatedAt: NOW,
      }),
    );

    // Server-rule OTP verification on Spark: WRONG OTP rejected, RIGHT OTP immediately marks collected
    await assertFails(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        collectorSubmittedOtp: '1111',
        pickupOtpVerified: true,
        status: 'collected',
        statusTimeline: [
          { status: 'open', at: NOW, byUid: 'cust-1' },
          { status: 'assigned', at: NOW, byUid: 'cust-1' },
          { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
          { status: 'collected', at: NOW, byUid: 'coll-1' },
        ],
        updatedAt: NOW,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(collDb, 'bounties/BNT-ACTIVE'), {
        collectorSubmittedOtp: '4829',
        pickupOtpVerified: true,
        status: 'collected',
        statusTimeline: [
          { status: 'open', at: NOW, byUid: 'cust-1' },
          { status: 'assigned', at: NOW, byUid: 'cust-1' },
          { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
          { status: 'collected', at: NOW, byUid: 'coll-1' },
        ],
        updatedAt: NOW,
      }),
    );

    // Customer authoritatively confirms order received & rates collector
    await assertSucceeds(
      updateDoc(doc(custDb, 'bounties/BNT-ACTIVE'), {
        customerConfirmed: true,
        customerRatingGiven: 5,
        collectorWasLate: false,
        ratingComment: 'Quick and sealed intact!',
        status: 'delivered',
        deliveredAt: NOW,
        statusTimeline: [
          { status: 'open', at: NOW, byUid: 'cust-1' },
          { status: 'assigned', at: NOW, byUid: 'cust-1' },
          { status: 'heading_to_pickup', at: NOW, byUid: 'coll-1' },
          { status: 'collected', at: NOW, byUid: 'cust-1' },
          { status: 'delivered', at: NOW, byUid: 'cust-1' },
        ],
        updatedAt: NOW,
      }),
    );
  });
});
