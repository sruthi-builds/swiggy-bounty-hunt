import { ApplicationStatus, BountyStatus } from '../types';

export const QUICK_HANDOVER_CHIPS = [
  'Call on arrival',
  'Meet near reception',
  'Leave with hostel warden',
  'Ping on WhatsApp at lobby',
  'Wait by the bicycle stand',
];

export type StatusPillTone = 'blue' | 'orange' | 'yellow' | 'slate' | 'green' | 'red';

export const BOUNTY_STATUS_META: Record<
  BountyStatus,
  { label: string; tone: StatusPillTone; shortLabel: string }
> = {
  open: { label: 'Finding a Collector', shortLabel: 'Finding', tone: 'blue' },
  assigned: { label: 'Accepted · Active', shortLabel: 'Assigned', tone: 'orange' },
  heading_to_pickup: { label: 'Accepted · Active', shortLabel: 'Heading to Pickup', tone: 'orange' },
  collected: { label: 'Accepted · Active', shortLabel: 'Order Collected', tone: 'orange' },
  out_for_handover: { label: 'Accepted · Active', shortLabel: 'Out for Handover', tone: 'orange' },
  delivered: { label: 'Completed', shortLabel: 'Delivered', tone: 'green' },
  expired: { label: 'Expired / Taken', shortLabel: 'Expired', tone: 'slate' },
  cancelled: { label: 'Expired / Taken', shortLabel: 'Cancelled', tone: 'slate' },
  disputed: { label: 'Pending Approval', shortLabel: 'Disputed', tone: 'yellow' },
};

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; tone: StatusPillTone }
> = {
  pending: { label: 'Pending Approval', tone: 'yellow' },
  accepted: { label: 'Accepted · Active', tone: 'orange' },
  expired: { label: 'Expired / Taken', tone: 'slate' },
  withdrawn: { label: 'Expired / Taken', tone: 'slate' },
};

export const CUSTOMER_TRACKER_STEPS = [
  { key: 'open', label: 'Bounty Created' },
  { key: 'applications', label: 'Collector Applications' },
  { key: 'collected', label: 'Order Collected' },
  { key: 'delivered', label: 'Delivered' },
] as const;

export const COLLECTOR_TRACKER_STEPS = [
  { key: 'assigned', label: 'Assigned' },
  { key: 'heading_to_pickup', label: 'Heading to Pickup' },
  { key: 'collected', label: 'Order Collected' },
  { key: 'out_for_handover', label: 'Out for Handover' },
  { key: 'delivered', label: 'Delivered' },
] as const;

export const ACTIVE_COLLECTOR_STATUSES: BountyStatus[] = [
  'assigned',
  'heading_to_pickup',
  'collected',
  'out_for_handover',
];
