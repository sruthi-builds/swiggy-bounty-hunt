import { BountyStatus } from '../types';

export function getCustomerTrackerStepIndex(
  status: BountyStatus,
  applicationCount: number,
): number {
  if (status === 'delivered') return 3;
  if (status === 'collected' || status === 'out_for_handover') return 2;
  if (status === 'assigned' || status === 'heading_to_pickup' || applicationCount > 0) return 1;
  return 0;
}

export function getCollectorTrackerStepIndex(status: BountyStatus): number {
  switch (status) {
    case 'assigned':
      return 0;
    case 'heading_to_pickup':
      return 1;
    case 'collected':
      return 2;
    case 'out_for_handover':
      return 3;
    case 'delivered':
      return 4;
    default:
      return 0;
  }
}

export function getNextCollectorStatus(status: BountyStatus): BountyStatus | null {
  switch (status) {
    case 'assigned':
      return 'heading_to_pickup';
    case 'heading_to_pickup':
      return 'collected'; // gated by OTP
    case 'collected':
      return 'out_for_handover';
    case 'out_for_handover':
      return 'delivered';
    default:
      return null;
  }
}

export function getNextStatusCtaLabel(status: BountyStatus): string {
  switch (status) {
    case 'assigned':
      return 'Start Heading to Pickup';
    case 'heading_to_pickup':
      return 'Verify OTP & Mark Collected';
    case 'collected':
      return 'Mark Out for Handover';
    case 'out_for_handover':
      return 'Waiting for Customer Delivery Confirm';
    default:
      return 'Completed';
  }
}
