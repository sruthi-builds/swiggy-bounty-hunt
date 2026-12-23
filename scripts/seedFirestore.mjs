/**
 * Safe, idempotent Firestore seed script for Swiggy Bounty Hunt.
 *
 * Seeds:
 *  - campuses/snuc (Shiv Nadar University Chennai)
 *  - campuses/snu-noida (Shiv Nadar University Delhi NCR)
 *  - config/rewardRules (default slabs, 20% cap, 30-day expiry, 10/month cap)
 *
 * Usage:
 *  1) Set GOOGLE_APPLICATION_CREDENTIALS=<path-to-service-account.json>
 *     (OR FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 for local emulator)
 *  2) Run: node scripts/seedFirestore.mjs
 *
 * Never commit service account JSON keys into the repository.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const admin = require('../functions/node_modules/firebase-admin');

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error(
    'Missing credentials. Set GOOGLE_APPLICATION_CREDENTIALS or FIRESTORE_EMULATOR_HOST before running.',
  );
  process.exit(1);
}

admin.initializeApp();
const db = admin.firestore();

const now = new Date().toISOString();

const SNUC_CAMPUS = {
  id: 'snuc',
  name: 'Shiv Nadar University Chennai',
  shortName: 'SNU Chennai',
  city: 'Kelambakkam, Chennai',
  emailDomains: ['snuchennai.edu.in'],
  isActive: true,
  pickupPoints: [
    { id: 'main-gate', label: 'Main Campus Gate', shortLabel: 'Main Gate', zone: 'gate', x: 12, y: 52, walkMins: 0, distanceMeters: 0 },
    { id: 'south-gate', label: 'South Service Gate', shortLabel: 'South Gate', zone: 'gate', x: 16, y: 80, walkMins: 0, distanceMeters: 0 },
  ],
  handoverLocations: [
    { id: 'hostel-a', label: 'Hostel Block A', shortLabel: 'Hostel A', zone: 'hostel', x: 68, y: 22, walkMins: 5, distanceMeters: 420 },
    { id: 'hostel-b', label: 'Hostel Block B', shortLabel: 'Hostel B', zone: 'hostel', x: 82, y: 36, walkMins: 6, distanceMeters: 490 },
    { id: 'hostel-c', label: 'Hostel Block C', shortLabel: 'Hostel C', zone: 'hostel', x: 84, y: 66, walkMins: 7, distanceMeters: 560 },
    { id: 'academic-block', label: 'Academic Block', shortLabel: 'Academic', zone: 'academic', x: 48, y: 44, walkMins: 4, distanceMeters: 310 },
    { id: 'central-library', label: 'Central Library', shortLabel: 'Library', zone: 'academic', x: 52, y: 68, walkMins: 4, distanceMeters: 340 },
    { id: 'food-court', label: 'Campus Food Court', shortLabel: 'Food Court', zone: 'common', x: 38, y: 28, walkMins: 3, distanceMeters: 220 },
  ],
};

const SNU_NOIDA = {
  id: 'snu-noida',
  name: 'Shiv Nadar University Delhi NCR',
  shortName: 'SNU Delhi NCR',
  city: 'Greater Noida',
  emailDomains: ['snu.edu.in'],
  isActive: true,
  pickupPoints: [
    { id: 'gate-1', label: 'Main Campus Gate', shortLabel: 'Gate 1', zone: 'gate', x: 14, y: 50, walkMins: 0, distanceMeters: 0 },
  ],
  handoverLocations: [
    { id: 'hostel-towers', label: 'Hostel Towers', shortLabel: 'Towers', zone: 'hostel', x: 78, y: 34, walkMins: 7, distanceMeters: 550 },
    { id: 'library-atrium', label: 'Library Atrium', shortLabel: 'Library', zone: 'academic', x: 50, y: 56, walkMins: 4, distanceMeters: 330 },
  ],
};

const REWARD_RULES = {
  fixedRewardAmount: 25,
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
  updatedAt: now,
  updatedBy: 'seed-script',
};

async function seedDocIfMissing(path, data) {
  const ref = db.doc(path);
  const created = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return false;
    tx.create(ref, data);
    return true;
  });
  if (created) {
    console.log(`Created ${path}`);
  } else {
    console.log(`Skipped ${path} (already exists — preserved existing data)`);
  }
}

async function seed() {
  await seedDocIfMissing('campuses/snuc', SNUC_CAMPUS);
  await seedDocIfMissing('campuses/snu-noida', SNU_NOIDA);
  await seedDocIfMissing('config/rewardRules', REWARD_RULES);
  console.log('Idempotent non-destructive seed complete.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
