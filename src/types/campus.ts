export interface CampusLocationNode {
  id: string;
  label: string;
  shortLabel?: string;
  zone: 'gate' | 'hostel' | 'academic' | 'common';
  x: number; // 0..100 SVG coordinate
  y: number; // 0..100 SVG coordinate
  walkMins: number;
  distanceMeters: number;
}

export interface RewardSlab {
  id: string;
  minOrder: number;
  maxOrder: number;
  rewardAmount: number;
  label: string;
}

export interface RewardRulesConfig {
  /** Fixed cashback per completed pickup, independent of food order value */
  fixedRewardAmount: number;
  /** Retained optional field for backwards compatibility with older docs */
  slabs?: RewardSlab[];
  maxRedemptionPercent: number;
  expiryDays: number;
  monthlyRewardCap: number;
  cutoffMinutesBeforeArrival: number;
  nonTransferable: boolean;
  noCashWithdrawal: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface CampusConfig {
  id: string;
  name: string;
  shortName: string;
  city: string;
  emailDomains: string[];
  pickupPoints: CampusLocationNode[];
  handoverLocations: CampusLocationNode[];
  isActive: boolean;
}
