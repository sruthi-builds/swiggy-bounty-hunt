export interface Dispute {
  id: string;
  bountyId: string;
  orderId: string;
  campusId: string;
  raisedByUid: string;
  raisedByName: string;
  reason: string;
  status: 'open' | 'investigating' | 'resolved';
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminUserCapRow {
  uid: string;
  displayName: string;
  email: string;
  studentId: string;
  campusId: string;
  rewardedCount: number;
  capLimit: number;
  monthKey: string;
  verifiedStatus: string;
  isBlocked?: boolean;
  blockedReason?: string;
}
