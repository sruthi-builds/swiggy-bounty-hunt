import { Bounty, CollectorSnapshot } from '../types';

export interface LiveCollectorStats {
  ratingAvg: number;
  ratingCount: number;
  completedAsCollector: number;
  reliabilityScore: number;
}

/**
 * Derives authoritative live collector stats from customer-confirmed delivered bounties
 * merged with any pre-existing profile snapshot stats. Safe on Firebase Spark because only
 * customers (or trusted Cloud Functions) can transition a bounty to `delivered` and set ratings.
 */
export function computeLiveCollectorStats(
  collectorId: string,
  bounties: Bounty[],
  fallback?: Partial<CollectorSnapshot>,
): LiveCollectorStats {
  const baseRatingAvg = fallback?.ratingAvg ?? 0;
  const baseRatingCount = fallback?.ratingCount ?? 0;
  const baseCompleted = fallback?.completedAsCollector ?? 0;
  const baseReliability = fallback?.reliabilityScore ?? 100;

  const delivered = bounties.filter(
    (b) => b.selectedCollectorId === collectorId && b.status === 'delivered',
  );
  const rated = delivered.filter(
    (b) => typeof b.customerRatingGiven === 'number' && b.customerRatingGiven > 0,
  );
  const lateCount = delivered.filter((b) => b.collectorWasLate === true).length;

  const totalRatingCount = Math.max(baseRatingCount, rated.length);
  let ratingAvg = baseRatingAvg;
  if (rated.length > 0) {
    // Combine only if base already has ratings beyond the visible delivered list
    const ratedSum = rated.reduce((sum, b) => sum + (b.customerRatingGiven ?? 0), 0);
    if (baseRatingCount > rated.length) {
      ratingAvg = Number(
        ((baseRatingAvg * baseRatingCount + ratedSum) / (baseRatingCount + rated.length)).toFixed(1),
      );
    } else {
      ratingAvg = Number((ratedSum / rated.length).toFixed(1));
    }
  }

  const completedAsCollector = Math.max(baseCompleted, delivered.length);
  const reliabilityScore = Math.max(40, Math.min(100, baseReliability - lateCount * 4));

  return {
    ratingAvg,
    ratingCount: totalRatingCount,
    completedAsCollector,
    reliabilityScore,
  };
}
