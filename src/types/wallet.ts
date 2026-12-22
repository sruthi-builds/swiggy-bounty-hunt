export type WalletTxType = 'credit_bounty' | 'debit_redemption' | 'expiry' | 'admin_adjustment';

export interface WalletSummary {
  uid: string;
  availableBalance: number;
  totalEarned: number;
  totalRedeemed: number;
  expiringSoonAmount: number;
  nextExpiryDays: number | null;
  pendingRedemption: number;
  updatedAt: string;
}

export interface WalletTransaction {
  txId: string;
  uid: string;
  type: WalletTxType;
  amount: number; // positive credit, negative debit/expiry
  remainingAmount: number;
  bountyId: string | null;
  orderId: string | null;
  description: string;
  status: 'completed' | 'applied_to_next_order' | 'expired';
  expiresAt: string | null;
  createdAt: string;
}

export interface MonthlyRewardCounter {
  id: string; // `${uid}_${YYYY-MM}`
  uid: string;
  monthKey: string;
  campusId: string;
  rewardedCount: number;
  capLimit: number;
  bountyIds: string[];
  updatedAt: string;
}
