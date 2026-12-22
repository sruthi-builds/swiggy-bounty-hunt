import {
  RewardRulesConfig,
  SwiggyAddress,
  SwiggyCartSummary,
  SwiggyMcpHealth,
  SwiggyMcpMode,
  SwiggyMcpResult,
  SwiggyMenuItem,
  SwiggyOrderTracking,
  SwiggyRestaurant,
  SwiggyVertical,
} from '../types';
import { findRewardSlab } from '../utils/rewardCalculator';

const MODE_STORAGE_KEY = 'swiggy_bounty_hunt_mcp_mode';
const PROXY_BASE = (import.meta.env.VITE_SWIGGY_MCP_PROXY_URL as string | undefined) || '/api/swiggy-mcp';

function readEnvDefaultMode(): SwiggyMcpMode {
  const raw = String(import.meta.env.VITE_SWIGGY_MCP_MODE ?? 'auto').toLowerCase();
  if (raw === 'live' || raw === 'mock') return raw;
  return 'auto';
}

export function getMcpMode(): SwiggyMcpMode {
  try {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'auto' || stored === 'live' || stored === 'mock') return stored;
  } catch {
    // ignore storage errors
  }
  return readEnvDefaultMode();
}

export function setMcpMode(mode: SwiggyMcpMode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

// ───────────────────────────── Campus-Safe Mock Fallback Fixtures ─────────────────────────────

const MOCK_ADDRESSES: SwiggyAddress[] = [
  {
    id: 'mock-addr-snuc-gate',
    label: 'SNUC Main Campus Gate',
    formattedAddress: 'Rajiv Gandhi Salai (OMR), Kalavakkam, Kelambakkam, Chennai',
  },
];

const MOCK_RESTAURANTS: SwiggyRestaurant[] = [
  {
    id: 'mock-a2b',
    name: 'A2B - Adyar Ananda Bhavan',
    cuisine: 'South Indian · Pure Veg',
    etaMinutes: 22,
    rating: 4.5,
    distanceKm: 3.1,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-behrouz',
    name: 'Behrouz Biryani',
    cuisine: 'Biryani · Mughlai',
    etaMinutes: 28,
    rating: 4.4,
    distanceKm: 4.2,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-dominos',
    name: 'Domino’s Pizza',
    cuisine: 'Pizzas · Fast Food',
    etaMinutes: 24,
    rating: 4.2,
    distanceKm: 2.9,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-chaikings',
    name: 'Chai Kings',
    cuisine: 'Beverages · Snacks',
    etaMinutes: 16,
    rating: 4.6,
    distanceKm: 1.8,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-kfc',
    name: 'KFC',
    cuisine: 'Burgers · Crispy Chicken',
    etaMinutes: 25,
    rating: 4.3,
    distanceKm: 3.6,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-wowmomo',
    name: 'Wow! Momo',
    cuisine: 'Momos · Tibetan',
    etaMinutes: 20,
    rating: 4.4,
    distanceKm: 2.5,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-subway',
    name: 'Subway',
    cuisine: 'Healthy · Sandwiches',
    etaMinutes: 19,
    rating: 4.5,
    distanceKm: 2.2,
    availabilityStatus: 'OPEN',
  },
  {
    id: 'mock-baskin',
    name: 'Baskin Robbins',
    cuisine: 'Ice Cream · Desserts',
    etaMinutes: 18,
    rating: 4.7,
    distanceKm: 2.0,
    availabilityStatus: 'OPEN',
  },
];

const MOCK_MENUS: Record<string, SwiggyMenuItem[]> = {
  'mock-a2b': [
    { id: 'm1', name: 'Ghee Roast Dosa', price: 155, isVeg: true, category: 'Dosa' },
    { id: 'm2', name: 'Paneer Butter Masala', price: 220, isVeg: true, category: 'Mains' },
    { id: 'm3', name: 'Filter Coffee', price: 45, isVeg: true, category: 'Beverages' },
    { id: 'm4', name: 'Mini Tiffin Combo', price: 189, isVeg: true, category: 'Combos' },
  ],
  'mock-behrouz': [
    { id: 'b1', name: 'Subz-e-Biryani Bowl', price: 299, isVeg: true, category: 'Biryani' },
    { id: 'b2', name: 'Zaikedaar Paneer Biryani', price: 369, isVeg: true, category: 'Biryani' },
    { id: 'b3', name: 'Mint Raita', price: 45, isVeg: true, category: 'Sides' },
    { id: 'b4', name: 'Gulab Jamun (2 pcs)', price: 95, isVeg: true, category: 'Desserts' },
  ],
  'mock-dominos': [
    { id: 'd1', name: 'Farmhouse Medium Pizza', price: 399, isVeg: true, category: 'Pizza' },
    { id: 'd2', name: 'Peppy Paneer Medium', price: 449, isVeg: true, category: 'Pizza' },
    { id: 'd3', name: 'Stuffed Garlic Bread', price: 169, isVeg: true, category: 'Sides' },
    { id: 'd4', name: 'Pepsi (475 ml)', price: 60, isVeg: true, category: 'Drinks' },
  ],
  'mock-chaikings': [
    { id: 'c1', name: 'Dum Chai Flask (500 ml)', price: 170, isVeg: true, category: 'Chai' },
    { id: 'c2', name: 'Bun Butter Jam', price: 65, isVeg: true, category: 'Snacks' },
    { id: 'c3', name: 'Veg Puff', price: 40, isVeg: true, category: 'Snacks' },
    { id: 'c4', name: 'Ginger Chai Flask (500 ml)', price: 185, isVeg: true, category: 'Chai' },
  ],
  'mock-kfc': [
    { id: 'k1', name: 'Classic Zinger Burger', price: 199, isVeg: false, category: 'Burgers' },
    { id: 'k2', name: 'Veg Zinger Box Meal', price: 289, isVeg: true, category: 'Meals' },
    { id: 'k3', name: 'Hot Wings (4 pcs)', price: 179, isVeg: false, category: 'Sides' },
    { id: 'k4', name: 'Choco Lava Cake', price: 109, isVeg: true, category: 'Desserts' },
  ],
  'mock-wowmomo': [
    { id: 'w1', name: 'Steamed Paneer Momos (8 pcs)', price: 179, isVeg: true, category: 'Momos' },
    { id: 'w2', name: 'Pan-Fried Schezwan Momos', price: 215, isVeg: true, category: 'Momos' },
    { id: 'w3', name: 'Moburg Veg', price: 129, isVeg: true, category: 'Burgers' },
    { id: 'w4', name: 'Masala Lemonade', price: 69, isVeg: true, category: 'Drinks' },
  ],
  'mock-subway': [
    { id: 's1', name: 'Paneer Tikka Sub (6-inch)', price: 229, isVeg: true, category: 'Subs' },
    { id: 's2', name: 'Aloo Patty Sub (6-inch)', price: 189, isVeg: true, category: 'Subs' },
    { id: 's3', name: 'Double Choco Chip Cookie', price: 59, isVeg: true, category: 'Desserts' },
    { id: 's4', name: 'Iced Coffee', price: 95, isVeg: true, category: 'Drinks' },
  ],
  'mock-baskin': [
    { id: 'i1', name: 'Belgian Chocolate Tub (500 ml)', price: 499, isVeg: true, category: 'Tubs' },
    { id: 'i2', name: 'Mississippi Mud Scoop', price: 145, isVeg: true, category: 'Scoops' },
    { id: 'i3', name: 'Cotton Candy Scoop', price: 125, isVeg: true, category: 'Scoops' },
    { id: 'i4', name: 'Hot Fudge Sundae', price: 220, isVeg: true, category: 'Sundaes' },
  ],
};

const MOCK_CARTS: Record<SwiggyVertical, SwiggyCartSummary> = {
  food: {
    vertical: 'food',
    storeName: 'A2B - Adyar Ananda Bhavan',
    items: [
      { name: 'Ghee Roast Dosa', quantity: 1, price: 155 },
      { name: 'Paneer Butter Masala', quantity: 1, price: 220 },
      { name: 'Filter Coffee', quantity: 2, price: 90 },
    ],
    itemSubtotal: 465,
    taxesAndFees: 35,
    eligibleCartValue: 465,
    updatedAt: new Date().toISOString(),
  },
  instamart: {
    vertical: 'instamart',
    storeName: 'Swiggy Instamart · Kelambakkam',
    items: [
      { name: 'Amul Taaza Toned Milk (1 L)', quantity: 2, price: 112 },
      { name: 'Lay’s Classic Salted (50 g)', quantity: 3, price: 60 },
      { name: 'Nescafé Classic Jar (45 g)', quantity: 1, price: 195 },
      { name: 'Classmate A4 Notebook', quantity: 2, price: 160 },
    ],
    itemSubtotal: 527,
    taxesAndFees: 28,
    eligibleCartValue: 527,
    updatedAt: new Date().toISOString(),
  },
};

// ───────────────────────────── Proxy Client Helpers ─────────────────────────────

interface ProxyResponse {
  ok: boolean;
  code?: string;
  message?: string;
  result?: unknown;
}

async function callProxyReadTool(
  vertical: SwiggyVertical,
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<{ ok: true; raw: unknown } | { ok: false; reason: string }> {
  try {
    const res = await fetch(`${PROXY_BASE}/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vertical, toolName, arguments: args }),
    });
    const json = (await res.json()) as ProxyResponse;
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        reason: json.message || `MCP proxy returned HTTP ${res.status}`,
      };
    }
    return { ok: true, raw: json.result };
  } catch {
    return { ok: false, reason: 'Local MCP proxy unreachable.' };
  }
}

function extractToolPayload(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  // Standard MCP tools/call returns { content: [{ type: 'text', text: '{...}' }] }
  if (Array.isArray(obj.content)) {
    const textEntry = obj.content.find(
      (c): c is { type: string; text: string } =>
        Boolean(c && typeof c === 'object' && (c as { type?: string }).type === 'text' && typeof (c as { text?: string }).text === 'string'),
    );
    if (textEntry) {
      try {
        return JSON.parse(textEntry.text) as Record<string, unknown>;
      } catch {
        return { text: textEntry.text };
      }
    }
  }
  return obj;
}

async function runWithFallback<T>(params: {
  mode?: SwiggyMcpMode;
  vertical: SwiggyVertical;
  toolName: string;
  args?: Record<string, unknown>;
  mapLive: (payload: Record<string, unknown>) => T;
  mockData: () => T;
}): Promise<SwiggyMcpResult<T>> {
  const mode = params.mode ?? getMcpMode();
  const fetchedAt = new Date().toISOString();

  if (mode === 'mock') {
    return {
      data: params.mockData(),
      source: 'mock_fallback',
      fetchedAt,
      fallbackReason: 'Mock mode selected.',
    };
  }

  const res = await callProxyReadTool(params.vertical, params.toolName, params.args);
  if (res.ok) {
    try {
      const payload = extractToolPayload(res.raw);
      return {
        data: params.mapLive(payload),
        source: 'mcp_live',
        fetchedAt,
      };
    } catch {
      if (mode === 'live') {
        throw new Error(`Unable to parse live Swiggy MCP response for ${params.toolName}.`);
      }
      return {
        data: params.mockData(),
        source: 'mock_fallback',
        fetchedAt,
        fallbackReason: `Unexpected MCP schema returned by ${params.toolName}.`,
      };
    }
  }

  if (mode === 'live') {
    throw new Error(res.reason);
  }

  return {
    data: params.mockData(),
    source: 'mock_fallback',
    fetchedAt,
    fallbackReason: res.reason,
  };
}

// ───────────────────────────── Public Swiggy MCP API ─────────────────────────────

export async function checkSwiggyMcpHealth(): Promise<SwiggyMcpHealth | null> {
  try {
    const res = await fetch(`${PROXY_BASE}/health`);
    if (!res.ok) return null;
    return (await res.json()) as SwiggyMcpHealth;
  } catch {
    return null;
  }
}

export async function fetchSwiggyAddresses(
  vertical: SwiggyVertical = 'food',
  mode?: SwiggyMcpMode,
): Promise<SwiggyMcpResult<SwiggyAddress[]>> {
  return runWithFallback({
    mode,
    vertical,
    toolName: 'get_addresses',
    mapLive: (payload) => {
      const list = Array.isArray(payload.addresses) ? payload.addresses : [];
      return list.map((a: Record<string, unknown>, idx) => ({
        id: String(a.id ?? a.addressId ?? `addr-${idx}`),
        label: String(a.annotation ?? a.label ?? 'Saved Address'),
        formattedAddress: String(a.address ?? a.formattedAddress ?? ''),
      }));
    },
    mockData: () => MOCK_ADDRESSES,
  });
}

export async function fetchCampusRestaurants(
  addressId: string,
  query = '',
  mode?: SwiggyMcpMode,
): Promise<SwiggyMcpResult<SwiggyRestaurant[]>> {
  return runWithFallback({
    mode,
    vertical: 'food',
    toolName: 'search_restaurants',
    args: { addressId, ...(query.trim() ? { query: query.trim() } : {}) },
    mapLive: (payload) => {
      const list = Array.isArray(payload.restaurants) ? payload.restaurants : [];
      return list.map((r: Record<string, unknown>, idx) => ({
        id: String(r.id ?? `rest-${idx}`),
        name: String(r.name ?? 'Restaurant'),
        cuisine: Array.isArray(r.cuisines) ? r.cuisines.join(' · ') : String(r.cuisine ?? 'Food Delivery'),
        etaMinutes: Number(r.slaTime ?? r.etaMinutes ?? 25),
        rating: Number(r.avgRating ?? r.rating ?? 4.2),
        distanceKm: Number(r.distanceKm ?? 3.0),
        availabilityStatus: r.availabilityStatus === 'CLOSED' ? 'CLOSED' : 'OPEN',
      }));
    },
    mockData: () => {
      const q = query.trim().toLowerCase();
      return MOCK_RESTAURANTS.filter(
        (r) => !q || r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q),
      );
    },
  });
}

export async function fetchRestaurantMenu(
  restaurantId: string,
  addressId: string,
  mode?: SwiggyMcpMode,
): Promise<SwiggyMcpResult<SwiggyMenuItem[]>> {
  return runWithFallback({
    mode,
    vertical: 'food',
    toolName: 'get_restaurant_menu',
    args: { restaurantId, addressId },
    mapLive: (payload) => {
      const rawItems = Array.isArray(payload.items) ? payload.items : [];
      return rawItems.slice(0, 20).map((it: Record<string, unknown>, idx) => ({
        id: String(it.menu_item_id ?? it.id ?? `item-${idx}`),
        name: String(it.name ?? 'Menu Item'),
        price: Number(it.price ?? it.defaultPrice ?? 0) > 1000
          ? Math.round(Number(it.price ?? it.defaultPrice) / 100)
          : Number(it.price ?? it.defaultPrice ?? 0),
        isVeg: Boolean(it.isVeg ?? true),
        category: String(it.category ?? 'Recommended'),
      }));
    },
    mockData: () => MOCK_MENUS[restaurantId] ?? MOCK_MENUS['mock-a2b'],
  });
}

/**
 * Fetches the authenticated user's active Food or Instamart cart via MCP.
 * NOTE: Read-only! Never mutates the cart.
 */
export async function fetchLiveCart(
  vertical: SwiggyVertical,
  addressId?: string,
  mode?: SwiggyMcpMode,
): Promise<SwiggyMcpResult<SwiggyCartSummary>> {
  return runWithFallback({
    mode,
    vertical,
    toolName: vertical === 'food' ? 'get_food_cart' : 'get_cart',
    args: addressId ? { addressId } : {},
    mapLive: (payload) => {
      const rawItems = Array.isArray(payload.cartItems ?? payload.items)
        ? ((payload.cartItems ?? payload.items) as Array<Record<string, unknown>>)
        : [];
      const items = rawItems.map((it) => ({
        name: String(it.name ?? 'Item'),
        quantity: Number(it.quantity ?? 1),
        price: Number(it.price ?? it.finalPrice ?? 0),
      }));
      const bill = (payload.billBreakdown ?? {}) as Record<string, unknown>;
      const computedSubtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const itemSubtotal = Number(bill.itemTotal ?? payload.itemSubtotal ?? computedSubtotal);
      const taxesAndFees = Number(bill.taxes ?? bill.charges ?? 0);
      return {
        vertical,
        storeName: String(
          payload.restaurantName ??
            payload.storeName ??
            (vertical === 'food' ? 'Swiggy Food Cart' : 'Swiggy Instamart Cart'),
        ),
        items,
        itemSubtotal,
        taxesAndFees,
        eligibleCartValue: itemSubtotal,
        updatedAt: new Date().toISOString(),
      };
    },
    mockData: () => ({
      ...MOCK_CARTS[vertical],
      updatedAt: new Date().toISOString(),
    }),
  });
}

/**
 * Calls Swiggy Food MCP `track_food_order` (only covers orders belonging to the
 * authenticated OAuth 2.1 session token — NOT arbitrary students' regular orders).
 */
export async function trackActiveFoodOrder(
  orderId: string,
  mode?: SwiggyMcpMode,
): Promise<SwiggyMcpResult<SwiggyOrderTracking>> {
  return runWithFallback<SwiggyOrderTracking>({
    mode,
    vertical: 'food',
    toolName: 'track_food_order',
    args: { orderId },
    mapLive: (payload) => ({
      orderId,
      status:
        (payload.status as SwiggyOrderTracking['status']) ?? 'out_for_delivery',
      etaMinutes: typeof payload.etaMinutes === 'number' ? payload.etaMinutes : null,
      trackingUrl: typeof payload.trackingUrl === 'string' ? payload.trackingUrl : undefined,
      message: String(payload.message ?? 'Live tracking returned from Swiggy Food MCP.'),
    }),
    mockData: () => ({
      orderId,
      status: 'preparing',
      etaMinutes: 14,
      message:
        'Demo tracking preview. Live status requires the ordering student’s Swiggy OAuth 2.1 session token.',
    }),
  });
}

/**
 * Preview-only slab lookup for UI display.
 * Authoritative reward calculation, OTP verification, and wallet credits belong on the trusted backend.
 */
export function previewSlabForSubtotal(subtotal: number, rules: RewardRulesConfig) {
  return findRewardSlab(subtotal, rules);
}
