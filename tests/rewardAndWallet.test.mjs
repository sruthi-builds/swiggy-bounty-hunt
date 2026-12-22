import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// Pure logic mirrors src/utils/rewardCalculator.ts, src/utils/anonymize.ts & src/utils/tracker.ts
const VALUE_SLABS = [
  { id: 'slab-1', minOrder: 0, maxOrder: 249, rewardAmount: 15 },
  { id: 'slab-2', minOrder: 250, maxOrder: 499, rewardAmount: 25 },
  { id: 'slab-3', minOrder: 500, maxOrder: 899, rewardAmount: 40 },
  { id: 'slab-4', minOrder: 900, maxOrder: 1499, rewardAmount: 55 },
  { id: 'slab-5', minOrder: 1500, maxOrder: 99999, rewardAmount: 75 },
];

function getWeightBonus(weightKg) {
  if (weightKg >= 3.5) return 20;
  if (weightKg >= 2.0) return 10;
  if (weightKg >= 1.0) return 5;
  return 0;
}

function calculateBountyReward(amount, weightKg) {
  const slab = VALUE_SLABS.find((s) => amount >= s.minOrder && amount <= s.maxOrder) ?? VALUE_SLABS[VALUE_SLABS.length - 1];
  return Math.min(100, slab.rewardAmount + getWeightBonus(weightKg));
}

function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getAnonymousCollectorAlias(bountyId, collectorId) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const h = hashString(`${bountyId}:${collectorId}`);
  return `Collector #${letters[h % letters.length]}${((h >> 5) % 90) + 10}`;
}

function computeMaxRedeemable(cartValue, availableBalance, maxPercent = 20) {
  const safeCart = Math.max(0, cartValue);
  const safeBalance = Math.max(0, availableBalance);
  return Math.min(safeBalance, Math.floor((safeCart * maxPercent) / 100));
}

function consumeFifoLots(lots, requestedAmount, nowMs) {
  const active = [...lots]
    .filter((l) => l.status === 'completed' && l.remainingAmount > 0 && (!l.expiresAt || Date.parse(l.expiresAt) > nowMs))
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'));

  let rem = requestedAmount;
  const consumed = [];
  for (const lot of active) {
    if (rem <= 0) break;
    const take = Math.min(lot.remainingAmount, rem);
    consumed.push({ id: lot.id, took: take, left: lot.remainingAmount - take });
    rem -= take;
  }
  return { consumed, unfulfilled: rem };
}

describe('Order Value & Package Weight Reward Calculation', () => {
  it('scales reward smoothly by food value slab and heavy-bag weight bonus, capped at ₹100', () => {
    assert.equal(calculateBountyReward(180, 0.5), 15);
    assert.equal(calculateBountyReward(420, 0.8), 25);
    assert.equal(calculateBountyReward(420, 1.4), 30);
    assert.equal(calculateBountyReward(680, 2.5), 50);
    assert.equal(calculateBountyReward(1200, 4.0), 75);
    assert.equal(calculateBountyReward(2200, 5.0), 95);
  });

  it('matches exact lower and upper value slab boundaries with no weight surcharge', () => {
    assert.equal(calculateBountyReward(249, 0.4), 15);
    assert.equal(calculateBountyReward(250, 0.4), 25);
    assert.equal(calculateBountyReward(499, 0.4), 25);
    assert.equal(calculateBountyReward(500, 0.4), 40);
    assert.equal(calculateBountyReward(899, 0.4), 40);
    assert.equal(calculateBountyReward(900, 0.4), 55);
    assert.equal(calculateBountyReward(1500, 0.4), 75);
  });
});

describe('Anonymous Collector Aliases', () => {
  it('generates deterministic privacy-preserving aliases scoped per bounty', () => {
    const a1 = getAnonymousCollectorAlias('BNT-101', 'uid-arjun');
    const a2 = getAnonymousCollectorAlias('BNT-101', 'uid-arjun');
    const b1 = getAnonymousCollectorAlias('BNT-202', 'uid-arjun');
    assert.equal(a1, a2);
    assert.match(a1, /^Collector #[A-Z]\d{2}$/);
    assert.notEqual(a1, b1);
  });
});

describe('20% Cart Redemption Cap', () => {
  it('caps redemption by 20% of cart value when balance is higher', () => {
    assert.equal(computeMaxRedeemable(500, 145, 20), 100);
    assert.equal(computeMaxRedeemable(465, 145, 20), 93);
    assert.equal(computeMaxRedeemable(527, 145, 20), 105);
  });

  it('caps redemption by available balance when balance is lower', () => {
    assert.equal(computeMaxRedeemable(500, 40, 20), 40);
    assert.equal(computeMaxRedeemable(1000, 145, 20), 145);
  });

  it('never returns negative values for invalid inputs', () => {
    assert.equal(computeMaxRedeemable(-100, 50, 20), 0);
    assert.equal(computeMaxRedeemable(500, -10, 20), 0);
  });
});

describe('FIFO 30-Day Expiry Lot Redemption', () => {
  it('skips expired lots and consumes soonest-expiring credits first', () => {
    const nowMs = Date.parse('2026-12-20T00:00:00Z');
    const lots = [
      { id: 'expired', status: 'completed', remainingAmount: 50, expiresAt: '2026-12-19T00:00:00Z' },
      { id: 'later', status: 'completed', remainingAmount: 60, expiresAt: '2027-01-15T00:00:00Z' },
      { id: 'soonest', status: 'completed', remainingAmount: 40, expiresAt: '2026-12-25T00:00:00Z' },
    ];
    const result = consumeFifoLots(lots, 70, nowMs);
    assert.equal(result.unfulfilled, 0);
    assert.deepEqual(result.consumed, [
      { id: 'soonest', took: 40, left: 0 },
      { id: 'later', took: 30, left: 30 },
    ]);
  });
});
