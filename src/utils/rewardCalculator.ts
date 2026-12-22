import { RewardRulesConfig, RewardSlab } from '../types';

export const DEFAULT_VALUE_SLABS: RewardSlab[] = [
  { id: 'slab-1', minOrder: 0, maxOrder: 249, rewardAmount: 15, label: '₹15 Cashback' },
  { id: 'slab-2', minOrder: 250, maxOrder: 499, rewardAmount: 25, label: '₹25 Cashback' },
  { id: 'slab-3', minOrder: 500, maxOrder: 899, rewardAmount: 40, label: '₹40 Cashback' },
  { id: 'slab-4', minOrder: 900, maxOrder: 1499, rewardAmount: 55, label: '₹55 Cashback' },
  { id: 'slab-5', minOrder: 1500, maxOrder: 99999, rewardAmount: 75, label: '₹75 Cashback' },
];

export const WEIGHT_BONUS_TIERS = [
  { maxKg: 0.99, bonus: 0, label: 'Light (< 1.0 kg)' },
  { maxKg: 1.99, bonus: 5, label: 'Medium (1.0–1.9 kg)' },
  { maxKg: 3.49, bonus: 10, label: 'Heavy (2.0–3.4 kg)' },
  { maxKg: 99, bonus: 20, label: 'Bulk (3.5+ kg)' },
] as const;

export const MAX_BOUNTY_REWARD = 100;

export function getActiveSlabs(rules?: RewardRulesConfig): RewardSlab[] {
  const slabs = rules?.slabs;
  if (Array.isArray(slabs) && slabs.length >= 2) {
    return slabs;
  }
  return DEFAULT_VALUE_SLABS;
}

/**
 * Matches the food order subtotal to its Swiggy-sponsored base reward slab.
 */
export function findRewardSlab(amount: number, rules: RewardRulesConfig): RewardSlab {
  const slabs = getActiveSlabs(rules);
  const safe = Math.max(0, Number(amount) || 0);
  return (
    slabs.find((s) => safe >= s.minOrder && safe <= s.maxOrder) ??
    slabs[slabs.length - 1] ??
    DEFAULT_VALUE_SLABS[1]
  );
}

/**
 * Estimates approximate package weight (kg) from item summary text & order value.
 * Handles explicit kg/g/L labels, item quantities (e.g. "2× Coffee"), and heavy keywords.
 */
export function estimateOrderWeightKg(itemSummary: string, orderAmount = 0): number {
  const text = String(itemSummary || '').toLowerCase();
  if (!text.trim()) {
    return Number(Math.min(6, Math.max(0.4, orderAmount / 400)).toFixed(1));
  }

  let totalKg = 0;

  // 1. Explicit metric measurements in item summary (e.g. "1.5 kg", "500g", "2L")
  const kgMatches = text.match(/(\d+(?:\.\d+)?)\s*kg\b/g) ?? [];
  for (const m of kgMatches) totalKg += parseFloat(m);
  const gMatches = text.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams)\b/g) ?? [];
  for (const m of gMatches) totalKg += parseFloat(m) / 1000;
  const lMatches = text.match(/(\d+(?:\.\d+)?)\s*(?:l|litre|litres|liter|liters)\b/g) ?? [];
  for (const m of lMatches) totalKg += parseFloat(m) * 1.0;

  // 2. Per-item heuristics across comma-separated line items
  const parts = text.split(/[,+]/).map((s) => s.trim()).filter(Boolean);
  let itemBasedKg = 0;
  for (const part of parts) {
    const qtyMatch = part.match(/^(\d+)\s*[x×]\s*/);
    const qty = qtyMatch ? Math.min(20, Math.max(1, parseInt(qtyMatch[1], 10))) : 1;

    let perUnit = 0.35; // average food box
    if (/bucket|family|party|feast|pack of 6|pack of 12|jumbo/.test(part)) perUnit = 1.2;
    else if (/biryani|thali|pizza|combo|meal|platter|box|rice|atta|grocery|groceries|oil/.test(part)) perUnit = 0.65;
    else if (/coffee|tea|chai|shake|juice|drink|cola|soda|milk|water|bottle|lassi|soup|bowl/.test(part)) perUnit = 0.4;
    else if (/dosa|idli|burger|wrap|roll|sandwich|puff|fries|noodles|pasta|curry|paneer|dal|roti|naan/.test(part)) perUnit = 0.35;
    else if (/cookie|muffin|brownie|sweet|dessert|chips|snack|bar/.test(part)) perUnit = 0.2;

    itemBasedKg += qty * perUnit;
  }

  const combined = totalKg > 0 ? Math.max(totalKg, itemBasedKg * 0.7) : itemBasedKg;
  // Slightly account for high-value orders that may omit full item counts
  const fallbackFloor = orderAmount > 0 ? Math.min(3.5, orderAmount / 700) : 0.3;
  const clamped = Math.min(6.0, Math.max(0.3, Math.max(combined, fallbackFloor)));
  return Number(clamped.toFixed(1));
}

export function getWeightBonus(weightKg: number): { bonus: number; tierLabel: string } {
  const safe = Math.max(0, Number(weightKg) || 0);
  const tier =
    WEIGHT_BONUS_TIERS.find((t) => safe <= t.maxKg) ??
    WEIGHT_BONUS_TIERS[WEIGHT_BONUS_TIERS.length - 1];
  return { bonus: tier.bonus, tierLabel: tier.label };
}

export interface BountyRewardBreakdown {
  slab: RewardSlab;
  baseReward: number;
  approxWeightKg: number;
  weightBonus: number;
  weightTierLabel: string;
  totalReward: number;
}

/**
 * Computes final Swiggy-sponsored Collector cashback from BOTH order value slab
 * and approximate package weight bonus, capped at ₹100 (₹0 fee to the customer).
 */
export function calculateBountyReward(
  orderAmount: number,
  itemSummary: string,
  rules: RewardRulesConfig,
  explicitWeightKg?: number,
): BountyRewardBreakdown {
  const slab = findRewardSlab(orderAmount, rules);
  const baseReward = slab.rewardAmount;
  const approxWeightKg =
    typeof explicitWeightKg === 'number' && Number.isFinite(explicitWeightKg) && explicitWeightKg > 0
      ? Number(Math.min(6.0, Math.max(0.3, explicitWeightKg)).toFixed(1))
      : estimateOrderWeightKg(itemSummary, orderAmount);
  const { bonus: weightBonus, tierLabel: weightTierLabel } = getWeightBonus(approxWeightKg);
  const totalReward = Math.min(MAX_BOUNTY_REWARD, baseReward + weightBonus);

  return {
    slab,
    baseReward,
    approxWeightKg,
    weightBonus,
    weightTierLabel,
    totalReward,
  };
}

export function getFixedRewardAmount(rules: RewardRulesConfig): number {
  return findRewardSlab(400, rules).rewardAmount;
}

export function computeMaxRedeemable(
  cartValue: number,
  availableBalance: number,
  maxPercent = 20,
): number {
  const safeCart = Math.max(0, cartValue);
  const safeBalance = Math.max(0, availableBalance);
  const pctCap = Math.floor((safeCart * maxPercent) / 100);
  return Math.min(safeBalance, pctCap);
}

export function formatSlabRange(slab: RewardSlab): string {
  if (slab.maxOrder >= 99999) return `₹${slab.minOrder.toLocaleString('en-IN')}+`;
  return `₹${slab.minOrder.toLocaleString('en-IN')}–₹${slab.maxOrder.toLocaleString('en-IN')}`;
}
