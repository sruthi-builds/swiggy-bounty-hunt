import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Footprints,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Radio,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useSwiggyMcp } from '../context/SwiggyMcpContext';
import { useToast } from '../context/ToastContext';
import {
  chooseSelfCollection,
  createSimulatedOrder,
  subscribeOrder,
} from '../services/dataService';
import { trackActiveFoodOrder } from '../services/swiggyMcp';
import { Order, SwiggyDataSource, SwiggyOrderTracking } from '../types';
import { formatINR } from '../utils/formatters';
import { findRewardSlab, formatSlabRange } from '../utils/rewardCalculator';
import { McpSourceBadge } from '../components/common/McpSourceBadge';
import { EmptyState } from '../components/common/EmptyState';
import { Plus } from 'lucide-react';

export const CollectionChoicePage: React.FC = () => {
  const { orderId = '' } = useParams();
  const navigate = useNavigate();
  const { user, isDemoMode } = useAuth();
  const { rewardRules, selectedCampus } = useCampus();
  const { mode } = useSwiggyMcp();
  const { showToast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingTrack, setCheckingTrack] = useState(false);
  const [trackingInfo, setTrackingInfo] = useState<{
    data: SwiggyOrderTracking;
    source: SwiggyDataSource;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    return subscribeOrder(orderId, setOrder);
  }, [orderId]);

  const demoFallbackOrder: Order = {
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

  if (!isDemoMode && (!order || orderId === 'new')) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={Plus}
          title="No active order selected"
          description="Simulate a new confirmed order in Firestore to choose between self-pickup and Swiggy Bounty Hunt."
          action={
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                if (!user) return;
                setSaving(true);
                try {
                  const created = await createSimulatedOrder(user, selectedCampus);
                  showToast(`Order ${created.orderId} created!`);
                  navigate(`/orders/${created.orderId}/choice`);
                } finally {
                  setSaving(false);
                }
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Creating...' : 'Simulate New Order'}
            </button>
          }
        />
      </div>
    );
  }

  const activeOrder: Order = order ?? demoFallbackOrder;

  const slab = findRewardSlab(activeOrder.prepaidAmount, rewardRules);

  const handleSelfCollect = async () => {
    setSaving(true);
    try {
      await chooseSelfCollection(activeOrder.orderId);
      showToast(`Got it! ${activeOrder.orderId} marked for self-pickup at ${activeOrder.pickupPointLabel}.`);
      navigate('/customer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Order Confirmation Banner */}
      <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-600 to-emerald-500 p-6 text-white shadow-elevated">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold tracking-wide">
                  ORDER CONFIRMED
                </span>
                <span className="font-mono text-sm font-extrabold">{activeOrder.orderId}</span>
              </div>
              <h1 className="mt-1.5 text-2xl font-extrabold">{activeOrder.restaurantName}</h1>
              <p className="mt-0.5 text-xs text-emerald-50">{activeOrder.itemSummary}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-right backdrop-blur-sm">
            <p className="text-[11px] font-medium text-emerald-100">Prepaid Online</p>
            <p className="text-xl font-extrabold">{formatINR(activeOrder.prepaidAmount)}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-4 text-xs font-semibold">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-emerald-200" />
              Arriving in ~{activeOrder.etaMinutes} mins
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-emerald-200" />
              Drop point: {activeOrder.pickupPointLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-200" />
              {selectedCampus.name}
            </span>
          </div>
          <button
            type="button"
            disabled={checkingTrack}
            onClick={async () => {
              setCheckingTrack(true);
              try {
                const res = await trackActiveFoodOrder(activeOrder.orderId, mode);
                setTrackingInfo({
                  data: res.data,
                  source: res.source,
                  reason: res.fallbackReason,
                });
              } catch (err) {
                setTrackingInfo(null);
                showToast(
                  err instanceof Error ? err.message : 'Unable to reach Swiggy MCP tracking.',
                  'error',
                );
              } finally {
                setCheckingTrack(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/25 transition-colors disabled:opacity-60"
          >
            <Radio className="h-3.5 w-3.5" />
            {checkingTrack ? 'Checking...' : 'Check Tracking (MCP)'}
          </button>
        </div>
        {trackingInfo && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/95 px-4 py-2.5 text-xs text-slate-800">
            <span>
              <span className="font-bold">Status: {trackingInfo.data.status}</span> —{' '}
              {trackingInfo.data.message}
            </span>
            <McpSourceBadge source={trackingInfo.source} reason={trackingInfo.reason} />
          </div>
        )}
      </div>

      {/* Heading */}
      <div className="text-center">
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
          How would you like to collect this order?
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Choose self-pickup or let a verified {selectedCampus.shortName} student bring it to your
          hostel or block for free.
        </p>
      </div>

      {/* Two Choice Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Option 1: Self Collect */}
        <div className="card flex flex-col justify-between p-6 transition-all hover:border-slate-300 hover:shadow-elevated">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Footprints className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">I’ll collect it myself</h3>
            <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
              Walk to <span className="font-semibold text-slate-700">{activeOrder.pickupPointLabel}</span>{' '}
              when the delivery partner arrives. Standard OTP handover.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-slate-400" />
                Zero waiting for peer matching
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-slate-400" />
                Direct pickup from the Swiggy partner
              </li>
            </ul>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSelfCollect}
            className="btn-secondary mt-6 w-full"
          >
            Confirm Self-Pickup
          </button>
        </div>

        {/* Option 2: Bounty Hunt */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#FC8019] bg-white p-6 shadow-elevated">
          <div className="absolute right-4 top-4 rounded-full bg-[#FFF4EA] border border-[#FFD8B5] px-2.5 py-1 text-[11px] font-bold text-[#C2410C]">
            ₹0 · Swiggy Sponsored
          </div>
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FC8019] text-white shadow-sm">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              Let someone collect it for me
            </h3>
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#C2410C]">
              Swiggy Bounty Hunt
            </p>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              A verified campus student picks up from {activeOrder.pickupPointLabel} and hands it
              over at your hostel, library, or academic block.
            </p>

            <div className="mt-4 rounded-xl border border-[#FFD8B5] bg-[#FFF4EA] p-3">
              <p className="text-xs font-bold text-[#9A3412]">
                Collector Reward: {slab.label} ({formatSlabRange(slab)})
              </p>
              <p className="mt-0.5 text-[11px] text-[#C2410C]">
                100% funded by Swiggy Wallet cashback — you pay ₹0 extra.
              </p>
            </div>
          </div>

          <Link
            to={`/orders/${activeOrder.orderId}/create-bounty`}
            className="btn-primary mt-6 w-full"
          >
            Create Pickup Bounty
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
