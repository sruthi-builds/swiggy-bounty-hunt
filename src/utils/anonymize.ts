import { BountyApplication } from '../types';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a privacy-preserving anonymous alias scoped to one bounty.
 * Prevents friend rings & keeps collector identities private until handover.
 */
export function getAnonymousCollectorAlias(bountyId: string, collectorId: string): string {
  const h = hashString(`${bountyId}:${collectorId}`);
  const letter = LETTERS[h % LETTERS.length];
  const digit = (h >> 5) % 90 + 10; // 10..99
  return `Collector #${letter}${digit}`;
}

/**
 * Deterministically shuffles/jumbles collector applications for a bounty
 * so customers evaluate rating & pickup count rather than arrival order or names.
 */
export function shuffleApplicantsJumbled(
  apps: BountyApplication[],
  bountyId: string,
): BountyApplication[] {
  return [...apps].sort((a, b) => {
    const ha = hashString(`order:${bountyId}:${a.collectorId}`);
    const hb = hashString(`order:${bountyId}:${b.collectorId}`);
    return ha - hb;
  });
}
