import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Send, Sparkles, Clock, UtensilsCrossed, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useSwiggyMcp } from '../context/SwiggyMcpContext';
import { useToast } from '../context/ToastContext';
import { createSimulatedOrder, publishBounty, subscribeOrder } from '../services/dataService';
import { EmptyState } from '../components/common/EmptyState';
import {
  fetchCampusRestaurants,
  fetchRestaurantMenu,
  fetchSwiggyAddresses,
} from '../services/swiggyMcp';
import { Order, SwiggyDataSource, SwiggyMenuItem, SwiggyRestaurant } from '../types';
import {
  calculateBountyReward,
  estimateOrderWeightKg,
  formatSlabRange,
  getActiveSlabs,
  WEIGHT_BONUS_TIERS,
} from '../utils/rewardCalculator';
import { formatINR } from '../utils/formatters';
import { RewardSlabBadge } from '../components/common/RewardSlabBadge';
import { McpSourceBadge } from '../components/common/McpSourceBadge';
import { HandoverChips } from '../components/bounty/HandoverChips';
import { CampusRouteMap } from '../components/common/CampusRouteMap';

export const CreateBountyPage: React.FC = () => {
  const { orderId = '' } = useParams();
  const navigate = useNavigate();
  const { user, isDemoMode } = useAuth();
  const { selectedCampus, rewardRules } = useCampus();
  const { mode } = useSwiggyMcp();
  const { showToast } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [handoverId, setHandoverId] = useState(
    selectedCampus.handoverLocations[1]?.id ?? selectedCampus.handoverLocations[0].id,
  );
  const [chips, setChips] = useState<string[]>(['Call on arrival']);
  const [instructions, setInstructions] = useState('Call on arrival. Meet near hostel reception.');
  const [publishing, setPublishing] = useState(false);
  const [weightOverrideKg, setWeightOverrideKg] = useState<number | null>(null);

  // Optional Swiggy MCP Menu Lookup state
  const [menuOpen, setMenuOpen] = useState(false);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpError, setMcpError] = useState('');
  const [mcpSource, setMcpSource] = useState<{ source: SwiggyDataSource; reason?: string } | null>(null);
  const [mcpAddressId, setMcpAddressId] = useState('');
  const [restaurants, setRestaurants] = useState<SwiggyRestaurant[]>([]);
  const [selectedRestId, setSelectedRestId] = useState('');
  const [menuItems, setMenuItems] = useState<SwiggyMenuItem[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [mcpLoadedMode, setMcpLoadedMode] = useState<string | null>(null);
  const [overrideOrder, setOverrideOrder] = useState<Partial<Order> | null>(null);

  useEffect(() => {
    return subscribeOrder(orderId, setOrder);
  }, [orderId]);

  if (!isDemoMode && (!order || orderId === 'new')) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={Plus}
          title="Order not found"
          description="Create a real order record in Firestore before publishing a pickup bounty."
          action={
            <button
              type="button"
              onClick={async () => {
                if (!user) return;
                const created = await createSimulatedOrder(user, selectedCampus);
                navigate(`/orders/${created.orderId}/create-bounty`);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Simulate New Order
            </button>
          }
        />
      </div>
    );
  }

  const baseOrder: Order = order ?? {
    orderId: orderId || 'SWG12345',
    customerId: user?.uid ?? 'demo-ananya',
    campusId: selectedCampus.id,
    restaurantName: 'A2B - Adyar Ananda Bhavan',
    itemSummary: 'Ghee Roast Dosa, Paneer Butter Masala, 2× Filter Coffee',
    prepaidAmount: 420,
    etaMinutes: 14,
    pickupPointId: selectedCampus.pickupPoints[0].id,
    pickupPointLabel: selectedCampus.pickupPoints[0].label,
    collectionMode: null,
    bountyId: null,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const activeOrder: Order = overrideOrder ? { ...baseOrder, ...overrideOrder } : baseOrder;

  const handleLoadMcpRestaurants = async () => {
    setMcpError('');
    setMcpLoading(true);
    try {
      const addrRes = await fetchSwiggyAddresses('food', mode);
      const addrId = addrRes.data[0]?.id ?? 'mock-addr-snuc-gate';
      setMcpAddressId(addrId);
      const restRes = await fetchCampusRestaurants(addrId, '', mode);
      setRestaurants(restRes.data);
      setMcpSource({ source: restRes.source, reason: restRes.fallbackReason });
      setMcpLoadedMode(mode);
      if (restRes.data[0]) {
        setSelectedRestId(restRes.data[0].id);
        const menuRes = await fetchRestaurantMenu(restRes.data[0].id, addrId, mode);
        setMenuItems(menuRes.data);
        setSelectedItemIds([]);
      }
    } catch (err) {
      setRestaurants([]);
      setMenuItems([]);
      setSelectedItemIds([]);
      setMcpSource(null);
      setMcpLoadedMode(mode);
      setMcpError(err instanceof Error ? err.message : 'Unable to load Swiggy MCP menus.');
    } finally {
      setMcpLoading(false);
    }
  };

  const handleChangeRestaurant = async (restId: string) => {
    setSelectedRestId(restId);
    setMcpLoading(true);
    setMcpError('');
    try {
      const menuRes = await fetchRestaurantMenu(restId, mcpAddressId || 'mock-addr-snuc-gate', mode);
      setMenuItems(menuRes.data);
      setSelectedItemIds([]);
      setMcpSource({ source: menuRes.source, reason: menuRes.fallbackReason });
      setMcpLoadedMode(mode);
    } catch (err) {
      setMenuItems([]);
      setSelectedItemIds([]);
      setMcpSource(null);
      setMcpLoadedMode(mode);
      setMcpError(err instanceof Error ? err.message : 'Unable to load restaurant menu.');
    } finally {
      setMcpLoading(false);
    }
  };

  const applyMcpMenuSelection = () => {
    const chosen = menuItems.filter((i) => selectedItemIds.includes(i.id));
    if (chosen.length === 0) return;
    const subtotal = chosen.reduce((sum, i) => sum + i.price, 0);
    const rest = restaurants.find((r) => r.id === selectedRestId);
    setOverrideOrder({
      restaurantName: rest?.name ?? baseOrder.restaurantName,
      itemSummary: chosen.map((i) => i.name).join(', '),
      prepaidAmount: subtotal,
      etaMinutes: rest?.etaMinutes ?? baseOrder.etaMinutes,
    });
    showToast(`Order summary populated from ${mcpSource?.source === 'mcp_live' ? 'Live Swiggy MCP' : 'Mock Fallback'} (₹${subtotal}).`);
    setMenuOpen(false);
  };

  const pickup = selectedCampus.pickupPoints[0];
  const handover =
    selectedCampus.handoverLocations.find((l) => l.id === handoverId) ??
    selectedCampus.handoverLocations[0];
  const autoWeightKg = estimateOrderWeightKg(activeOrder.itemSummary, activeOrder.prepaidAmount);
  const effectiveWeightKg = weightOverrideKg ?? autoWeightKg;
  const reward = calculateBountyReward(
    activeOrder.prepaidAmount,
    activeOrder.itemSummary,
    rewardRules,
    effectiveWeightKg,
  );
  const activeSlabs = getActiveSlabs(rewardRules);

  const toggleChip = (chip: string) => {
    setChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip],
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    if (user.verifiedStatus !== 'verified') {
      showToast('Your student verification must be approved before publishing a bounty.', 'error');
      return;
    }
    setPublishing(true);
    try {
      await publishBounty({
        order: activeOrder,
        user,
        pickupPoint: pickup,
        handoverLocation: handover,
        instructions,
        quickChips: chips,
        rules: rewardRules,
        approxWeightKg: effectiveWeightKg,
      });
      showToast(`Bounty published for ${activeOrder.orderId}! Collectors notified live.`);
      navigate('/customer');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish bounty.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <Link to={`/orders/${orderId}/choice`} className="btn-secondary px-3 py-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Create Pickup Bounty</h1>
          <p className="text-xs text-slate-500">
            Pre-filled from order <span className="font-mono font-semibold">{activeOrder.orderId}</span>{' '}
            · {selectedCampus.name}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={handlePublish} className="space-y-5 lg:col-span-3">
          {/* Pre-filled order summary */}
          <div className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                  {activeOrder.orderId}
                </span>
                <h2 className="mt-2 text-base font-bold text-slate-900">
                  {activeOrder.restaurantName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{activeOrder.itemSummary}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Prepaid Order</p>
                <p className="text-lg font-extrabold text-slate-900">
                  {formatINR(activeOrder.prepaidAmount)}
                </p>
                <p className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <Clock className="h-3 w-3" />
                  ETA ~{activeOrder.etaMinutes} min
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <RewardSlabBadge
                amount={reward.totalReward}
                rangeLabel={formatSlabRange(reward.slab)}
                approxWeightKg={reward.approxWeightKg}
                weightBonus={reward.weightBonus}
                sponsored
              />

              {/* Approx Package Weight Adjuster */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor="weight-slider" className="font-semibold text-slate-700">
                    Approx. Package Weight
                  </label>
                  <span className="font-bold text-slate-900">
                    ~{effectiveWeightKg.toFixed(1)} kg{' '}
                    <span className="font-medium text-[#C2410C]">
                      ({reward.weightBonus > 0 ? `+₹${reward.weightBonus} bonus` : 'No surcharge'})
                    </span>
                  </span>
                </div>
                <input
                  id="weight-slider"
                  type="range"
                  min={0.3}
                  max={6.0}
                  step={0.1}
                  value={effectiveWeightKg}
                  onChange={(e) => setWeightOverrideKg(Number(e.target.value))}
                  className="mt-2 w-full accent-[#FC8019]"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Base ({formatSlabRange(reward.slab)}): ₹{reward.baseReward} + Weight: +₹
                    {reward.weightBonus}
                  </span>
                  {weightOverrideKg !== null && (
                    <button
                      type="button"
                      onClick={() => setWeightOverrideKg(null)}
                      className="font-semibold text-[#C2410C] hover:underline"
                    >
                      Reset auto ({autoWeightKg.toFixed(1)} kg)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Swiggy MCP Menu & Subtotal Lookup */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !menuOpen;
                    setMenuOpen(next);
                    if (next && (restaurants.length === 0 || mcpLoadedMode !== mode)) {
                      void handleLoadMcpRestaurants();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] hover:underline"
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  {menuOpen ? 'Hide Swiggy MCP Menu Lookup' : 'Populate from Swiggy MCP Menu'}
                </button>
                {mcpSource && (
                  <McpSourceBadge source={mcpSource.source} reason={mcpSource.reason} />
                )}
              </div>

              {menuOpen && (
                <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  {mcpError && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                      {mcpError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedRestId}
                      onChange={(e) => void handleChangeRestaurant(e.target.value)}
                      disabled={mcpLoading || restaurants.length === 0}
                      className="input-field flex-1 py-1.5 text-xs"
                    >
                      {restaurants.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.etaMinutes} min · ★{r.rating})
                        </option>
                      ))}
                    </select>
                  </div>

                  {mcpLoading ? (
                    <p className="text-xs text-slate-500">Loading menu...</p>
                  ) : (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                      {menuItems.map((item) => {
                        const checked = selectedItemIds.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                              checked
                                ? 'border-[#FC8019] bg-[#FFF4EA]'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 font-medium text-slate-800">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedItemIds((prev) =>
                                    prev.includes(item.id)
                                      ? prev.filter((id) => id !== item.id)
                                      : [...prev, item.id],
                                  )
                                }
                                className="accent-[#FC8019]"
                              />
                              {item.name}
                            </span>
                            <span className="font-bold text-slate-700">{formatINR(item.price)}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                    <span className="text-xs text-slate-600">
                      Selected subtotal:{' '}
                      <span className="font-bold text-slate-900">
                        {formatINR(
                          menuItems
                            .filter((i) => selectedItemIds.includes(i.id))
                            .reduce((sum, i) => sum + i.price, 0),
                        )}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={selectedItemIds.length === 0}
                      onClick={applyMcpMenuSelection}
                      className="btn-soft px-3 py-1.5 text-xs"
                    >
                      Use Selected Subtotal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Handover location & instructions */}
          <div className="card space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pickup Point (Gate)
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
                  <MapPin className="h-4 w-4 text-[#FC8019]" />
                  {pickup.label}
                </div>
              </div>
              <div>
                <label
                  htmlFor="handover-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Handover Location
                </label>
                <select
                  id="handover-select"
                  value={handover.id}
                  onChange={(e) => setHandoverId(e.target.value)}
                  className="input-field mt-1.5"
                >
                  {selectedCampus.handoverLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.label} ({loc.distanceMeters}m · ~{loc.walkMins}m walk)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Quick Instruction Chips
              </label>
              <div className="mt-2">
                <HandoverChips selected={chips} onToggle={toggleChip} />
              </div>
            </div>

            <div>
              <label
                htmlFor="handover-notes"
                className="block text-xs font-semibold text-slate-700"
              >
                Handover Instructions
              </label>
              <textarea
                id="handover-notes"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Room/floor details, landmark, or calling preference..."
                className="input-field mt-1.5 resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Sparkles className="h-4 w-4 text-[#FC8019]" />
                <span>You will approve a collector before pickup begins.</span>
              </div>
              <button type="submit" disabled={publishing} className="btn-primary">
                <Send className="h-4 w-4" />
                {publishing ? 'Publishing...' : 'Publish Bounty'}
              </button>
            </div>
          </div>
        </form>

        {/* Right preview column */}
        <div className="space-y-4 lg:col-span-2">
          <CampusRouteMap campus={selectedCampus} pickup={pickup} handover={handover} />

          <div className="card p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Reward Economics ({selectedCampus.shortName})
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Calculated from <span className="font-semibold text-slate-700">food value slab</span>{' '}
              + <span className="font-semibold text-slate-700">approx. package weight</span> (max
              ₹100). Customer pays ₹0.
            </p>
            <div className="mt-3 space-y-1.5">
              {activeSlabs.map((s) => {
                const isActive = s.id === reward.slab.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      isActive
                        ? 'border border-[#FC8019] bg-[#FFF4EA] font-bold text-[#9A3412]'
                        : 'bg-slate-50 text-slate-600'
                    }`}
                  >
                    <span>Order {formatSlabRange(s)}</span>
                    <span>₹{s.rewardAmount}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 border-t border-slate-100 pt-2.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Heavy-Bag Weight Bonus
              </p>
              {WEIGHT_BONUS_TIERS.map((t) => {
                const active = t.label === reward.weightTierLabel;
                return (
                  <div
                    key={t.label}
                    className={`flex items-center justify-between rounded-md px-2 py-1 text-[11px] ${
                      active ? 'bg-[#FFF4EA] font-bold text-[#9A3412]' : 'text-slate-500'
                    }`}
                  >
                    <span>{t.label}</span>
                    <span>{t.bonus > 0 ? `+₹${t.bonus}` : '₹0'}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              <span className="font-semibold text-slate-700">Last 5-minute cutoff:</span> If no
              anonymous verified collector is selected by 5 minutes before arrival, you’ll be
              prompted to collect the order yourself.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
