export type CollectionMode = 'self' | 'bounty' | null;

export interface Order {
  orderId: string;
  customerId: string;
  campusId: string;
  restaurantName: string;
  itemSummary: string;
  prepaidAmount: number;
  etaMinutes: number;
  pickupPointId: string;
  pickupPointLabel: string;
  collectionMode: CollectionMode;
  bountyId: string | null;
  status: 'confirmed' | 'bounty_open' | 'picked_up' | 'delivered';
  createdAt: string;
  updatedAt: string;
}
