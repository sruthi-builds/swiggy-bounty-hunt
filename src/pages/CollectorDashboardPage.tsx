import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Wallet,
  CheckCircle2,
  Gauge,
  Navigation,
  KeyRound,
  ArrowRight,
  PackageSearch,
  XCircle,
  Lock,
  MapPin,
  ShieldAlert,
  Radio,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';
import {
  advanceBountyStatus,
  applyForBounty,
  releaseBountyByCollector,
  savePackageProofPhoto,
  subscribeCollectorApplications,
  subscribeBounties,
  subscribeBountyOtp,
  subscribeMonthlyCounter,
  subscribeWallet,
  updateCollectorLocationStatus,
  verifyPickupOtp,
} from '../services/dataService';
import { useCloudFunctions } from '../config/firebase';
import {
  Bounty,
  BountyApplication,
  MonthlyRewardCounter,
  WalletSummary,
} from '../types';
import {
  ACTIVE_COLLECTOR_STATUSES,
  COLLECTOR_TRACKER_STEPS,
} from '../config/constants';
import {
  getCollectorTrackerStepIndex,
  getNextCollectorStatus,
  getNextStatusCtaLabel,
} from '../utils/tracker';
import { formatINR } from '../utils/formatters';
import { computeLiveCollectorStats } from '../utils/collectorStats';
import { KpiCard } from '../components/common/KpiCard';
import { StatusPill } from '../components/common/StatusPill';
import { ProgressStepper } from '../components/bounty/ProgressStepper';
import { AvailableBountyCard } from '../components/bounty/AvailableBountyCard';
import { OtpVerifyModal } from '../components/bounty/OtpVerifyModal';
import { PackagePhotoProof } from '../components/bounty/PackagePhotoProof';
import { CampusRouteMap } from '../components/common/CampusRouteMap';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';

export const CollectorDashboardPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const { selectedCampus, rewardRules, searchQuery } = useCampus();
  const { showToast } = useToast();

  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [appsMap, setAppsMap] = useState<Record<string, BountyApplication[]>>({});
  const [wallet, setWallet] = useState<WalletSummary>({
    uid: user?.uid ?? '',
    availableBalance: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    expiringSoonAmount: 0,
    nextExpiryDays: null,
    pendingRedemption: 0,
    updatedAt: new Date().toISOString(),
  });
  const [counter, setCounter] = useState<MonthlyRewardCounter>({
    id: '',
    uid: user?.uid ?? '',
    monthKey: '',
    campusId: selectedCampus.id,
    rewardedCount: 0,
    capLimit: rewardRules.monthlyRewardCap,
    bountyIds: [],
    updatedAt: new Date().toISOString(),
  });
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [applyTarget, setApplyTarget] = useState<Bounty | null>(null);
  const [applyEta, setApplyEta] = useState(6);
  const [applyNote, setApplyNote] = useState('Walking past Main Gate right now, can pick it up!');
  const [activeOtpHint, setActiveOtpHint] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [submittingApply, setSubmittingApply] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [selectedActiveBountyId, setSelectedActiveBountyId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const u1 = subscribeBounties(selectedCampus.id, setBounties);
    const u2 = subscribeWallet(user.uid, setWallet);
    const u3 = subscribeMonthlyCounter(
      user.uid,
      selectedCampus.id,
      rewardRules.monthlyRewardCap,
      setCounter,
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [user, selectedCampus.id, rewardRules.monthlyRewardCap]);

  useEffect(() => {
    if (!user) return;
    return subscribeCollectorApplications(user.uid, setAppsMap);
  }, [user]);

  const activeAssignments = useMemo(
    () =>
      bounties.filter(
        (b) =>
          b.selectedCollectorId === user?.uid && ACTIVE_COLLECTOR_STATUSES.includes(b.status),
      ),
    [bounties, user],
  );
  const activeAssignment =
    activeAssignments.find((b) => b.bountyId === selectedActiveBountyId) ??
    activeAssignments[0] ??
    null;

  useEffect(() => {
    if (!activeAssignment || !isDemoMode) {
      setActiveOtpHint(null);
      return;
    }
    return subscribeBountyOtp(activeAssignment.bountyId, setActiveOtpHint);
  }, [activeAssignment?.bountyId, isDemoMode]);

  const availableBounties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bounties
      .filter((b) => b.status === 'open')
      // Customers who published a bounty must never be able to pick it up themselves
      .filter((b) => b.customerId !== user?.uid)
      .filter(
        (b) =>
          !q ||
          b.orderId.toLowerCase().includes(q) ||
          b.restaurantName.toLowerCase().includes(q) ||
          b.handoverLocation.label.toLowerCase().includes(q),
      );
  }, [bounties, searchQuery, user?.uid]);

  const myApplications = useMemo(() => {
    if (!user) return [];
    const rows: { app: BountyApplication; bounty: Bounty }[] = [];
    Object.entries(appsMap).forEach(([bountyId, list]) => {
      const mine = list.find((a) => a.collectorId === user.uid);
      const bounty = bounties.find((b) => b.bountyId === bountyId);
      if (mine && bounty) rows.push({ app: mine, bounty });
    });
    return rows.sort((a, b) => b.app.createdAt.localeCompare(a.app.createdAt));
  }, [appsMap, bounties, user]);

  const isSparkDerived = !isDemoMode && !useCloudFunctions;
  const prevDeliveredIdsRef = React.useRef<Set<string> | null>(null);
  const confirmedDeliveries = useMemo(
    () =>
      bounties.filter(
        (b) => b.selectedCollectorId === user?.uid && b.status === 'delivered',
      ),
    [bounties, user?.uid],
  );
  useEffect(() => {
    const currentIds = new Set(confirmedDeliveries.map((b) => b.bountyId));
    if (prevDeliveredIdsRef.current !== null) {
      confirmedDeliveries.forEach((b) => {
        if (!prevDeliveredIdsRef.current!.has(b.bountyId)) {
          showToast(
            `Order ${b.orderId} confirmed delivered! +₹${b.rewardAmount} cashback added to your Bounty Wallet.`,
          );
        }
      });
    }
    prevDeliveredIdsRef.current = currentIds;
  }, [confirmedDeliveries, showToast]);
  const derivedEarned = confirmedDeliveries.reduce((sum, b) => sum + b.rewardAmount, 0);
  const derivedMonthlyCount = confirmedDeliveries.slice(0, rewardRules.monthlyRewardCap).length;
  const effectiveWallet = isSparkDerived
    ? {
        ...wallet,
        availableBalance: Math.max(wallet.availableBalance, derivedEarned),
        totalEarned: Math.max(wallet.totalEarned, derivedEarned),
      }
    : wallet;
  const effectiveMonthlyCount = isSparkDerived
    ? Math.max(counter.rewardedCount, derivedMonthlyCount)
    : counter.rewardedCount;
  const capReached = effectiveMonthlyCount >= rewardRules.monthlyRewardCap;
  const completedCount = bounties.filter(
    (b) => b.selectedCollectorId === user?.uid && b.status === 'delivered',
  ).length;
  const myLiveStats = useMemo(
    () =>
      user
        ? computeLiveCollectorStats(user.uid, bounties, {
            ratingAvg: user.ratingAvg,
            ratingCount: user.ratingCount,
            completedAsCollector: user.completedAsCollector,
            reliabilityScore: user.reliabilityScore,
          })
        : null,
    [bounties, user],
  );
  const avgRatingDisplay =
    myLiveStats && myLiveStats.ratingCount > 0 ? myLiveStats.ratingAvg.toFixed(1) : null;
  const pendingCustomerOrder = useMemo(
    () =>
      bounties.find(
        (b) =>
          b.customerId === user?.uid &&
          ['open', 'assigned', 'heading_to_pickup', 'collected', 'out_for_handover'].includes(
            b.status,
          ),
      ) ?? null,
    [bounties, user?.uid],
  );
  const [updatingLocation, setUpdatingLocation] = useState(false);

  const handleToggleLiveLocation = async (turnOn: boolean, markReachedGate?: boolean) => {
    if (!activeAssignment) return;
    setUpdatingLocation(true);
    try {
      if (turnOn && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => resolve(),
            () => resolve(),
            { timeout: 3000 },
          );
        });
      }
      await updateCollectorLocationStatus(activeAssignment.bountyId, turnOn, markReachedGate);
      if (markReachedGate) {
        showToast(`Marked as reached ${activeAssignment.pickupPoint.label}. Customer can share OTP now.`);
      } else {
        showToast(
          turnOn
            ? 'Live location sharing enabled for this order.'
            : 'Live location sharing paused.',
          turnOn ? 'success' : 'info',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update live location.', 'error');
    } finally {
      setUpdatingLocation(false);
    }
  };

  const handleConfirmApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !applyTarget) return;
    setSubmittingApply(true);
    try {
      await applyForBounty({
        bounty: applyTarget,
        collector: user,
        etaMinutes: applyEta,
        note: applyNote,
      });
      showToast(`Applied for ${applyTarget.orderId}! Waiting for customer approval.`);
      setApplyTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply.', 'error');
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleAdvanceStatus = async () => {
    if (!user || !activeAssignment) return;
    const next = getNextCollectorStatus(activeAssignment.status);
    if (!next) return;
    if (next === 'collected' && !activeAssignment.pickupOtpVerified) {
      setOtpModalOpen(true);
      return;
    }
    if (next === 'delivered' && !isDemoMode && !useCloudFunctions) {
      showToast(
        'Hand over the sealed order and ask the Customer to click "Order Received — Confirm Delivered" so your cashback is released!',
        'info',
      );
      return;
    }
    setUpdatingStatus(true);
    try {
      const result = await advanceBountyStatus(activeAssignment.bountyId, next, user.uid);
      if (next === 'delivered') {
        showToast(
          result.rewardCredited
            ? `Delivered! ₹${result.rewardCredited} cashback credited to your Bounty Wallet.`
            : 'Order marked delivered!',
        );
      } else {
        showToast(`Status updated to ${next.replace(/_/g, ' ')}.`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (pendingCustomerOrder) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <div className="card border-[#FFD8B5] bg-gradient-to-br from-[#FFF4EA]/80 to-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FC8019]/15 text-[#C2410C]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-slate-900">
            Collector Dashboard Locked
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your own order{' '}
            <span className="font-mono font-bold text-slate-900">
              {pendingCustomerOrder.orderId}
            </span>{' '}
            ({pendingCustomerOrder.restaurantName}) is currently active. Per Bounty Hunt rules,
            your Collector dashboard stays locked until you receive and confirm your order.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700">
            Current status: <StatusPill status={pendingCustomerOrder.status} compact />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/customer" className="btn-primary">
              View My Pending Order
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Collector Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Pick up nearby orders at {selectedCampus.pickupPoints[0].label} and earn Swiggy Wallet
            cashback scaled by order value &amp; weight.
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
            capReached
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-[#FFD8B5] bg-[#FFF4EA] text-[#C2410C]'
          }`}
        >
          <Gauge className="h-4 w-4" />
          Monthly Limit: {effectiveMonthlyCount} / {rewardRules.monthlyRewardCap} rewarded pickups
        </div>
      </div>

      {user?.isBlocked && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-900">
          <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="font-bold">Account Blocked from Further Collections</p>
            <p className="mt-0.5">
              {user.blockedReason ||
                'Your collector access was restricted by Swiggy Admin following a missing-food report.'}
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Cashback Earned"
          value={formatINR(effectiveWallet.totalEarned)}
          sublabel="Lifetime campus rewards"
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          label="Available Wallet Balance"
          value={formatINR(effectiveWallet.availableBalance)}
          sublabel={
            effectiveWallet.expiringSoonAmount > 0
              ? `₹${effectiveWallet.expiringSoonAmount} expiring in ${effectiveWallet.nextExpiryDays ?? 5}d`
              : 'Ready to redeem (20% cap)'
          }
          icon={Wallet}
          accent="orange"
        />
        <KpiCard
          label="Completed Bounties"
          value={Math.max(completedCount, user?.completedAsCollector ?? 0)}
          sublabel={
            avgRatingDisplay
              ? `★ ${avgRatingDisplay} (${myLiveStats?.ratingCount ?? 0}) · ${myLiveStats?.reliabilityScore ?? 100}% reliable`
              : `${myLiveStats?.reliabilityScore ?? 100}% reliability score`
          }
          icon={CheckCircle2}
          accent="sky"
        />
        <KpiCard
          label="Monthly Reward Limit"
          value={`${effectiveMonthlyCount} / ${rewardRules.monthlyRewardCap}`}
          sublabel={capReached ? 'Cap reached for this month' : 'Resets on the 1st'}
          icon={Gauge}
          accent="amber"
          progress={{ current: effectiveMonthlyCount, max: rewardRules.monthlyRewardCap }}
        />
      </div>

      {/* Active Assignment(s) + Route */}
      {activeAssignment && (
        <div className="space-y-3">
          {activeAssignments.length > 1 && (
            <div className="card border-[#FFD8B5] bg-[#FFF4EA]/60 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#9A3412]">
                  {activeAssignments.length} Active Pickups Assigned to You
                </p>
                <span className="text-[11px] font-medium text-[#C2410C]">
                  Tap an order to manage OTP, photos &amp; handover
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeAssignments.map((b, idx) => {
                  const selected = b.bountyId === activeAssignment.bountyId;
                  return (
                    <button
                      key={b.bountyId}
                      type="button"
                      onClick={() => setSelectedActiveBountyId(b.bountyId)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                        selected
                          ? 'border-[#FC8019] bg-white font-bold text-slate-900 shadow-sm ring-1 ring-[#FC8019]'
                          : 'border-[#FFD8B5] bg-white/70 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-extrabold text-[#C2410C]">
                        #{idx + 1} · {b.orderId}
                      </span>
                      <span className="max-w-[140px] truncate">{b.restaurantName}</span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {b.handoverLocation.shortLabel ?? b.handoverLocation.label}
                      </span>
                      <span className="font-bold text-emerald-700">₹{b.rewardAmount}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-5 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Active Assignment
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {activeAssignment.orderId}
                  </span>
                  <StatusPill status={activeAssignment.status} compact />
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">
                  {activeAssignment.restaurantName}
                </h2>
                <p className="text-xs text-slate-500">
                  Verified Student Order · {activeAssignment.pickupPoint.label} →{' '}
                  {activeAssignment.handoverLocation.label}
                </p>
              </div>
              <div className="rounded-xl border border-[#FFD8B5] bg-[#FFF4EA] px-3.5 py-2 text-right">
                <p className="text-[10px] font-semibold uppercase text-[#C2410C]">Reward</p>
                <p className="text-lg font-extrabold text-[#9A3412]">
                  ₹{activeAssignment.rewardAmount}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <ProgressStepper
                steps={COLLECTOR_TRACKER_STEPS}
                currentIndex={getCollectorTrackerStepIndex(activeAssignment.status)}
              />
            </div>

            <div className="mt-5 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Customer Note:</span>{' '}
              {activeAssignment.instructions}
            </div>

            {/* Live Location Sharing & Gate Check-In */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio
                    className={`h-4 w-4 ${
                      activeAssignment.collectorLocationOn
                        ? 'text-emerald-600 animate-pulse'
                        : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Live Location:{' '}
                      <span
                        className={
                          activeAssignment.collectorLocationOn
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {activeAssignment.collectorLocationOn ? 'ON (Sharing)' : 'OFF (Required)'}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {activeAssignment.pickupOtpVerified
                        ? 'Pickup OTP verified! Order marked Collected on both dashboards.'
                        : activeAssignment.otpSharedByCustomer
                          ? 'Customer unlocked OTP — tap “I Collected at Gate (Enter OTP)” to verify!'
                          : 'Keep location ON and tap “I Reached Gate” so the customer can share OTP.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={updatingLocation}
                    onClick={() =>
                      void handleToggleLiveLocation(!activeAssignment.collectorLocationOn)
                    }
                    className={
                      activeAssignment.collectorLocationOn
                        ? 'rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100'
                        : 'btn-soft px-2.5 py-1.5 text-[11px]'
                    }
                  >
                    {activeAssignment.collectorLocationOn ? 'Turn Off' : 'Turn On Location'}
                  </button>
                  {!activeAssignment.collectorReachedGate && (
                    <button
                      type="button"
                      disabled={updatingLocation}
                      onClick={() => void handleToggleLiveLocation(true, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      I Reached Gate
                    </button>
                  )}
                  {activeAssignment.collectorReachedGate && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      At Gate
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Sealed Package Photo Proof (Pickup & Handover) */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <PackagePhotoProof
                label="Sealed Package at Pickup"
                subtitle="Upload photo before leaving the gate"
                kind="pickup"
                photoUrl={activeAssignment.pickupPhotoUrl}
                editable
                onSave={async (dataUrl) => {
                  try {
                    await savePackageProofPhoto(activeAssignment.bountyId, 'pickup', dataUrl);
                    showToast('Pickup sealed-package photo saved!');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Unable to save pickup photo.',
                      'error',
                    );
                  }
                }}
              />
              <PackagePhotoProof
                label="Sealed Package at Handover"
                subtitle="Upload photo upon reaching the customer"
                kind="handover"
                photoUrl={activeAssignment.handoverPhotoUrl}
                editable
                onSave={async (dataUrl) => {
                  try {
                    await savePackageProofPhoto(activeAssignment.bountyId, 'handover', dataUrl);
                    showToast('Handover sealed-package photo saved!');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Unable to save handover photo.',
                      'error',
                    );
                  }
                }}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {!activeAssignment.pickupOtpVerified &&
                ['assigned', 'heading_to_pickup'].includes(activeAssignment.status) && (
                  <button
                    type="button"
                    onClick={() => setOtpModalOpen(true)}
                    className="btn-primary"
                  >
                    <KeyRound className="h-4 w-4" />
                    I Collected at Gate (Enter OTP)
                  </button>
                )}
              <button
                type="button"
                disabled={updatingStatus}
                onClick={handleAdvanceStatus}
                className={
                  !activeAssignment.pickupOtpVerified &&
                  activeAssignment.status === 'heading_to_pickup'
                    ? 'hidden'
                    : !activeAssignment.pickupOtpVerified && activeAssignment.status === 'assigned'
                      ? 'btn-secondary'
                      : 'btn-primary'
                }
              >
                {updatingStatus ? 'Updating...' : getNextStatusCtaLabel(activeAssignment.status)}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  showToast(
                    `Walking route highlighted: ${activeAssignment.pickupPoint.label} → ${activeAssignment.handoverLocation.label} (${activeAssignment.handoverLocation.distanceMeters}m)`,
                    'info',
                  )
                }
                className="btn-secondary"
              >
                <Navigation className="h-4 w-4" />
                Navigate to Pickup
              </button>
              {['assigned', 'heading_to_pickup'].includes(activeAssignment.status) && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelReason('');
                    setCancelModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Pickup
                </button>
              )}
            </div>
          </div>

          <CampusRouteMap
            campus={selectedCampus}
            pickup={activeAssignment.pickupPoint}
            handover={activeAssignment.handoverLocation}
            status={activeAssignment.status}
          />
          </div>
        </div>
      )}

      {/* Recent Completed Deliveries & Cashback */}
      {confirmedDeliveries.length > 0 && (
        <div className="card border-emerald-200 bg-emerald-50/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Completed Deliveries &amp; Cashback Earned
              </h2>
              <p className="text-xs text-emerald-800/80">
                Confirmed delivered by the customer — cashback synced live to your Bounty Wallet
              </p>
            </div>
            <Link
              to="/wallet"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Wallet className="h-3.5 w-3.5" />
              Open Wallet
            </Link>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {confirmedDeliveries.slice(0, 6).map((b) => (
              <div
                key={b.bountyId}
                className="rounded-xl border border-emerald-200 bg-white p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-800">{b.orderId}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    +₹{b.rewardAmount}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-semibold text-slate-700">
                  {b.restaurantName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {b.handoverLocation.label}
                  {typeof b.customerRatingGiven === 'number'
                    ? ` · ★ ${b.customerRatingGiven}.0${b.collectorWasLate ? ' (late)' : ''}`
                    : ' · Confirmed Delivered'}
                </p>
                {b.ratingComment && (
                  <p className="mt-1 text-[11px] italic text-slate-600 truncate">
                    “{b.ratingComment}”
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available Bounties Feed + My Applications */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Live Available Bounties</h2>
              <p className="text-[11px] text-slate-500">
                Orders you published are hidden here so you cannot pick up your own order.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live · {availableBounties.length} open
            </span>
          </div>

          {availableBounties.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No open bounties right now"
              description="New orders posted by students will appear here in real time."
            />
          ) : (
            <div className="space-y-3">
              {availableBounties.map((b) => {
                const alreadyApplied = (appsMap[b.bountyId] ?? []).some(
                  (a) => a.collectorId === user?.uid,
                );
                return (
                  <AvailableBountyCard
                    key={b.bountyId}
                    bounty={b}
                    alreadyApplied={alreadyApplied}
                    isOwnBounty={b.customerId === user?.uid}
                    capReached={capReached}
                    isBlocked={Boolean(user?.isBlocked)}
                    onApply={setApplyTarget}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* My Applications */}
        <div className="card p-5 h-fit">
          <h3 className="text-sm font-bold text-slate-900">My Applications</h3>
          <p className="mt-0.5 text-xs text-slate-500">Live status across active &amp; past offers</p>

          <div className="mt-4 space-y-3">
            {myApplications.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                Apply to any open bounty on the left to track approval here.
              </p>
            ) : (
              myApplications.map(({ app, bounty }) => {
                const isCompleted =
                  bounty.status === 'delivered' && bounty.selectedCollectorId === user?.uid;
                return (
                  <div
                    key={`${bounty.bountyId}-${app.collectorId}`}
                    className={`rounded-xl border p-3 ${
                      isCompleted
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-slate-200/80 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800">
                        {bounty.orderId}
                      </span>
                      {isCompleted ? (
                        <StatusPill
                          label={`Completed · +₹${bounty.rewardAmount}`}
                          tone="green"
                          compact
                        />
                      ) : (
                        <StatusPill applicationStatus={app.status} compact />
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-700">
                      {bounty.restaurantName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {bounty.handoverLocation.label} · ₹{bounty.rewardAmount} reward
                      {isCompleted && typeof bounty.customerRatingGiven === 'number'
                        ? ` · Rated ★ ${bounty.customerRatingGiven}.0`
                        : ''}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* OTP Verify Modal */}
      {activeAssignment && (
        <OtpVerifyModal
          open={otpModalOpen}
          onClose={() => setOtpModalOpen(false)}
          orderId={activeAssignment.orderId}
          pickupLabel={activeAssignment.pickupPoint.label}
          demoOtpHint={activeOtpHint}
          onSubmitOtp={async (otp) => {
            const ok = await verifyPickupOtp(
              activeAssignment.bountyId,
              otp,
              user?.uid ?? '',
            );
            if (ok) {
              showToast(
                'OTP verified! Order marked Collected at Gate — Customer sees the update live.',
              );
            }
            return ok;
          }}
        />
      )}

      {/* Cancel Pickup Modal */}
      {activeAssignment && (
        <Modal
          open={cancelModalOpen}
          onClose={() => setCancelModalOpen(false)}
          title={`Cancel Pickup (${activeAssignment.orderId})`}
          subtitle="Let the customer know why you’re stuck — the bounty will immediately reopen for other collectors."
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              if (cancelReason.trim().length < 3) {
                showToast('Please enter a short reason before cancelling.', 'error');
                return;
              }
              setCancelling(true);
              try {
                await releaseBountyByCollector(activeAssignment.bountyId, user, cancelReason);
                showToast(
                  `Pickup cancelled. ${activeAssignment.orderId} is open again for other collectors.`,
                  'info',
                );
                setCancelModalOpen(false);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Unable to cancel pickup.', 'error');
              } finally {
                setCancelling(false);
              }
            }}
            className="space-y-4"
          >
            <div className="flex flex-wrap gap-1.5">
              {[
                'Stuck in class / lab',
                'Too far from Main Gate right now',
                'Phone battery / network issue',
                'Heavy rain / vehicle delay',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCancelReason(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    cancelReason === preset
                      ? 'border-rose-400 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Reason shown to Customer
              </label>
              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={300}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain briefly so the customer understands and knows it’s reopened..."
                className="input-field mt-1 resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="btn-secondary"
              >
                Keep Assignment
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Cancel & Reopen Bounty'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Apply Modal */}
      <Modal
        open={Boolean(applyTarget)}
        onClose={() => setApplyTarget(null)}
        title={`Apply for ${applyTarget?.orderId ?? ''}`}
        subtitle={
          applyTarget
            ? `${applyTarget.pickupPoint.label} → ${applyTarget.handoverLocation.label} · ₹${applyTarget.rewardAmount} cashback`
            : undefined
        }
      >
        <form onSubmit={handleConfirmApply} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Estimated Arrival at Gate (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={applyEta}
              onChange={(e) => setApplyEta(Number(e.target.value))}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Quick Note to Customer
            </label>
            <textarea
              rows={3}
              value={applyNote}
              onChange={(e) => setApplyNote(e.target.value)}
              className="input-field mt-1 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setApplyTarget(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={submittingApply} className="btn-primary">
              {submittingApply ? 'Submitting...' : 'Send Application'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
