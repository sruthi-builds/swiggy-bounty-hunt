export type SwiggyMcpMode = 'auto' | 'live' | 'mock';
export type SwiggyVertical = 'food' | 'instamart';
export type SwiggyDataSource = 'mcp_live' | 'mock_fallback';

export interface SwiggyMcpResult<T> {
  data: T;
  source: SwiggyDataSource;
  fetchedAt: string;
  fallbackReason?: string;
}

export interface SwiggyMcpHealth {
  ok: boolean;
  configured: boolean;
  authScheme: string;
  endpoints: {
    food: string;
    instamart: string;
  };
  allowedReadOnlyTools: Record<SwiggyVertical, string[]>;
  note: string;
}

export interface SwiggyAddress {
  id: string;
  label: string;
  formattedAddress: string;
}

export interface SwiggyRestaurant {
  id: string;
  name: string;
  cuisine: string;
  etaMinutes: number;
  rating: number;
  distanceKm: number;
  availabilityStatus: 'OPEN' | 'CLOSED';
}

export interface SwiggyMenuItem {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  category: string;
}

export interface SwiggyOrderTracking {
  orderId: string;
  status: 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'unavailable';
  etaMinutes: number | null;
  trackingUrl?: string;
  message: string;
}

export interface SwiggyCartSummary {
  vertical: SwiggyVertical;
  storeName: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  itemSubtotal: number;
  taxesAndFees: number;
  eligibleCartValue: number;
  updatedAt: string;
}
