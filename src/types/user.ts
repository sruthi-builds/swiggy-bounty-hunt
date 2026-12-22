export type UserRole = 'student' | 'admin';
export type ActiveMode = 'customer' | 'collector';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  campusId: string;
  studentId: string;
  hostelBlock: string;
  phone: string;
  role: UserRole;
  activeMode: ActiveMode;
  verifiedStatus: VerificationStatus;
  isBlocked?: boolean;
  blockedReason?: string;
  ratingAvg: number;
  ratingCount: number;
  reliabilityScore: number;
  totalOrders: number;
  completedAsCollector: number;
  completedAsCustomer: number;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationRequest {
  id: string;
  uid: string;
  campusId: string;
  studentName: string;
  email: string;
  studentId: string;
  hostelBlock: string;
  idCardNote: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}
