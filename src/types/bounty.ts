import { CampusLocationNode } from './campus';

export type BountyStatus =
  | 'open'
  | 'assigned'
  | 'heading_to_pickup'
  | 'collected'
  | 'out_for_handover'
  | 'delivered'
  | 'expired'
  | 'cancelled'
  | 'disputed';

export type ApplicationStatus = 'pending' | 'accepted' | 'expired' | 'withdrawn';

export interface CollectorSnapshot {
  uid: string;
  name: string;
  ratingAvg: number;
  ratingCount: number;
  reliabilityScore: number;
  completedAsCollector: number;
  hostelBlock?: string;
}

export interface StatusTimelineEntry {
  status: BountyStatus;
  at: string;
  byUid: string;
}

export interface Bounty {
  bountyId: string;
  orderId: string;
  campusId: string;
  customerId: string;
  customerName: string;
  restaurantName: string;
  itemSummary: string;
  prepaidAmount: number;
  slabId: string;
  rewardAmount: number;
  customerFee: number;
  sponsoredBy: 'swiggy';
  pickupPoint: CampusLocationNode;
  handoverLocation: CampusLocationNode;
  instructions: string;
  quickChips: string[];
  status: BountyStatus;
  selectedCollectorId: string | null;
  selectedCollectorSnapshot: CollectorSnapshot | null;
  applicationCount: number;
  pickupOtpVerified: boolean;
  rewardCredited: boolean;
  statusTimeline: StatusTimelineEntry[];
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  deliveredAt?: string;
  lastCancelReason?: string;
  lastCancelledByName?: string;
  lastCancelledAt?: string;
  // Final Bounty Hunt Challenge fields
  collectorLocationOn?: boolean;
  collectorLocationUpdatedAt?: string;
  collectorReachedGate?: boolean;
  otpSharedByCustomer?: boolean;
  collectorSubmittedOtp?: string;
  pickupPhotoUrl?: string;
  handoverPhotoUrl?: string;
  customerConfirmed?: boolean;
  customerRatingGiven?: number;
  collectorWasLate?: boolean;
  ratingComment?: string;
}

export interface BountySecret {
  bountyId: string;
  pickupOtp: string;
  customerId: string;
  selectedCollectorId: string | null;
  attempts: number;
  verified: boolean;
}

export interface BountyApplication {
  collectorId: string;
  bountyId: string;
  campusId: string;
  collectorSnapshot: CollectorSnapshot;
  etaMinutes: number;
  note: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  title: string;
  body: string;
  type: 'application' | 'selection' | 'status' | 'wallet' | 'verification' | 'dispute';
  bountyId?: string;
  read: boolean;
  createdAt: string;
}
