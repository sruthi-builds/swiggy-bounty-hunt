import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Package,
  CheckCircle2,
  Users,
  ShoppingBag,
  Plus,
  KeyRound,
  Wallet,
  Bike,
  AlertTriangle,
  Clock,
  Footprints,
  MapPin,
  Star,
  Flag,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';
import {
  cancelBountyByCustomer,
  confirmPickupByCustomer,
  confirmReceiptAndRate,
  createSimulatedOrder,
  reportMissingFood,
  selectCollectorAtomically,
  sharePickupOtpWithCollector,
  subscribeApplications,
  subscribeBounties,
  subscribeBountyOtp,
  subscribeOrders,
} from '../services/dataService';
import { Bounty, BountyApplication, Order } from '../types';
import { CUSTOMER_TRACKER_STEPS } from '../config/constants';
import { getCustomerTrackerStepIndex } from '../utils/tracker';
import { getAnonymousCollectorAlias, shuffleApplicantsJumbled } from '../utils/anonymize';
import { computeLiveCollectorStats } from '../utils/collectorStats';
import { KpiCard } from '../components/common/KpiCard';
import { StatusPill } from '../components/common/StatusPill';
import { ProgressStepper } from '../components/bounty/ProgressStepper';
import { ApplicantCard } from '../components/bounty/ApplicantCard';
import { PackagePhotoProof } from '../components/bounty/PackagePhotoProof';
import { CampusRouteMap } from '../components/common/CampusRouteMap';
import { BountyHistoryTable } from '../components/bounty/BountyHistoryTable';
import { EmptyState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';

export const CustomerDashboardPage: React.FC = () => {
  const { user, switchMode } = useAuth();
  const { selectedCampus, searchQuery } = useCampus();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [applications, setApplications] = useState<BountyApplication[]>([]);
  const [pickupOtp, setPickupOtp] = useState<string | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [tickNow, setTickNow] = useState(() => Date.now());

  // Modals: Confirm Receipt & Rate / Report Missing Food
  const [rateOpen, setRateOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(5);
  const [wasLate, setWasLate] = useState(false);
  const [ratingComment, setRatingComment] = useState('');
  const [confirming, setConfirming] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setTickNow(Date.now()), 10_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!user) return;
    const u1 = subscribeBounties(selectedCampus.id, setBounties);
    const u2 = subscribeOrders(user.uid, setOrders);
    return () => {
      u1();
      u2();
    };
  }, [user, selectedCampus.id]);

  const myBounties = useMemo(() => {
    if (!user) return [];
    const q = searchQuery.trim().toLowerCase();
    return bounties
      .filter((b) => b.customerId === user.uid)
      .filter(
        (b) =>
          !q ||
          b.orderId.toLowerCase().includes(q) ||
          b.restaurantName.toLowerCase().includes(q) ||
          b.handoverLocation.label.toLowerCase().includes(q),
      );
  }, [bounties, user, searchQuery]);

  const featuredBounty = useMemo(
    () =>
      myBounties.find((b) =>
        ['open', 'assigned', 'heading_to_pickup', 'collected', 'out_for_handover'].includes(
          b.status,
        ),
      ) ?? null,
    [myBounties],
  );

  useEffect(() => {
    if (!featuredBounty) {
      setApplications([]);
      setPickupOtp(null);
      return;
    }
    const u1 = subscribeApplications(featuredBounty.bountyId, setApplications);
    const u2 = subscribeBountyOtp(featuredBounty.bountyId, setPickupOtp);
    return () => {
      u1();
      u2();
    };
  }, [featuredBounty?.bountyId]);

  const jumbledApplications = useMemo(() => {
    if (!featuredBounty) return [];
    return shuffleApplicantsJumbled(applications, featuredBounty.bountyId).map((app) => {
      const live = computeLiveCollectorStats(app.collectorId, bounties, app.collectorSnapshot);
      return {
        ...app,
        collectorSnapshot: {
          ...app.collectorSnapshot,
          ...live,
        },
      };
    });
  }, [applications, bounties, featuredBounty?.bountyId]);

  const minsRemaining = featuredBounty
    ? Math.max(0, Math.ceil((new Date(featuredBounty.expiresAt).getTime() - tickNow) / 60_000))
    : null;
  const isLastFiveMins =
    featuredBounty?.status === 'open' && minsRemaining !== null && minsRemaining <= 5;

  const activeCount = myBounties.filter((b) =>
    ['open', 'assigned', 'heading_to_pickup', 'collected', 'out_for_handover'].includes(b.status),
  ).length;
  const completedCount = myBounties.filter((b) => b.status === 'delivered').length;
  const pendingAppsCount = applications.filter((a) => a.status === 'pending').length;

  const handleSelectApplicant = async (collectorId: string) => {
    if (!user || !featuredBounty) return;
    setSelectingId(collectorId);
    try {
      await selectCollectorAtomically(featuredBounty.bountyId, collectorId, user.uid);
      const alias = getAnonymousCollectorAlias(featuredBounty.bountyId, collectorId);
      showToast(`${alias} assigned! All other offers marked Expired / Taken.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Selection failed.', 'error');
    } finally {
      setSelectingId(null);
    }
  };

  const handleSelfCollectFallback = async () => {
    if (!user || !featuredBounty) return;
    try {
      await cancelBountyByCustomer(featuredBounty.bountyId, user.uid);
      showToast('Switched to self-pickup! Your Collector Dashboard is now unlocked.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to switch to self-pickup.', 'error');
    }
  };

  const handleSimulateOrder = async () => {
    if (!user) return;
    const created = await createSimulatedOrder(user, selectedCampus);
    showToast(`New order ${created.orderId} confirmed!`);
    navigate(`/orders/${created.orderId}/choice`);
  };

  const assignedAlias =
    featuredBounty?.selectedCollectorId
      ? getAnonymousCollectorAlias(featuredBounty.bountyId, featuredBounty.selectedCollectorId)
      : null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Customer Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Review anonymous collector ratings, verify live tracking &amp; sealed package photos at{' '}
            {selectedCampus.shortName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleSimulateOrder} className="btn-primary">
            <Plus className="h-4 w-4" />
            Simulate New Order
          </button>
          <button
            type="button"
            onClick={async () => {
              await switchMode('collector');
              navigate('/collector');
            }}
            className="btn-soft"
          >
            <Bike className="h-4 w-4" />
            Earn as Collector
          </button>
          <Link to="/wallet" className="btn-secondary">
            <Wallet className="h-4 w-4" />
            Wallet
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Active Bounties"
          value={activeCount}
          sublabel={activeCount > 0 ? 'Collector Mode locked until received' : 'Open or in transit'}
          icon={Package}
          accent="orange"
        />
        <KpiCard
          label="Completed Bounties"
          value={completedCount}
          sublabel="Confirmed & rated"
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Pending Applications"
          value={pendingAppsCount}
          sublabel="Shown jumbled & anonymous"
          icon={Users}
          accent="amber"
        />
        <KpiCard
          label="Total Orders"
          value={Math.max(orders.length, user?.totalOrders ?? 0)}
          sublabel={selectedCampus.shortName}
          icon={ShoppingBag}
          accent="sky"
        />
      </div>

      {/* Main Active Bounty + Route Preview */}
      {featuredBounty ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* 4-Step Progress Tracker */}
            <div className="card p-5">
              {/* Last 5 minutes self-collect cutoff warning */}
              {isLastFiveMins && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                  <div className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <p className="font-bold">
                        Last {minsRemaining} min — please collect your order yourself!
                      </p>
                      <p className="text-rose-700">
                        No collector has been assigned before the 5-minute cutoff window.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSelfCollectFallback()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <Footprints className="h-3.5 w-3.5" />
                    I’ll Collect Myself
                  </button>
                </div>
              )}

              {/* Collector cancelled banner */}
              {featuredBounty.status === 'open' && featuredBounty.lastCancelReason && (
                <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold">
                      Your previous collector stepped back — bounty reopened!
                    </p>
                    <p className="mt-0.5 text-amber-800">
                      <span className="font-semibold">Reason:</span> “{featuredBounty.lastCancelReason}”.
                      Other verified collectors can now send anonymous requests.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                      {featuredBounty.orderId}
                    </span>
                    <StatusPill status={featuredBounty.status} compact />
                    {featuredBounty.status === 'open' && minsRemaining !== null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        <Clock className="h-3 w-3 text-[#FC8019]" />
                        {minsRemaining}m left before cutoff
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    {featuredBounty.restaurantName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {featuredBounty.pickupPoint.label} → {featuredBounty.handoverLocation.label} ·{' '}
                    ₹{featuredBounty.rewardAmount} Swiggy Reward (based on ₹
                    {featuredBounty.prepaidAmount} order · ₹0 fee to you)
                  </p>
                  {assignedAlias && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
                      <EyeOff className="h-3.5 w-3.5" />
                      Assigned to {assignedAlias}
                    </p>
                  )}
                </div>

                {/* OTP Gate: visible once Customer clicks Share OTP + verifies collector-submitted OTP */}
                {pickupOtp && featuredBounty.selectedCollectorId && (
                  <div className="rounded-2xl border border-[#FFD8B5] bg-[#FFF4EA] px-4 py-2.5 text-center min-w-[165px]">
                    <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#C2410C]">
                      <KeyRound className="h-3 w-3" />
                      Pickup OTP
                    </p>
                    {featuredBounty.otpSharedByCustomer || featuredBounty.pickupOtpVerified ? (
                      <p className="mt-0.5 font-mono text-xl font-extrabold tracking-[0.25em] text-[#9A3412]">
                        {pickupOtp}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await sharePickupOtpWithCollector(featuredBounty.bountyId);
                          showToast(`Pickup OTP unlocked! Share it with ${assignedAlias}.`);
                        }}
                        className="mt-1 rounded-lg bg-[#FC8019] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#E57010]"
                      >
                        Share OTP
                      </button>
                    )}

                    {/* Live 2-step OTP handshake on Spark: Customer verifies Collector's submitted code */}
                    {!featuredBounty.pickupOtpVerified &&
                      ['assigned', 'heading_to_pickup'].includes(featuredBounty.status) && (
                        <div className="mt-2 border-t border-[#FFD8B5]/80 pt-2 space-y-1.5">
                          {featuredBounty.collectorSubmittedOtp && (
                            <p
                              className={`text-[10px] font-bold ${
                                featuredBounty.collectorSubmittedOtp === pickupOtp
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {featuredBounty.collectorSubmittedOtp === pickupOtp
                                ? `Collector entered ${featuredBounty.collectorSubmittedOtp} — Match!`
                                : `Entered ${featuredBounty.collectorSubmittedOtp} — Mismatch!`}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await confirmPickupByCustomer(featuredBounty.bountyId, user?.uid ?? '');
                                showToast(
                                  `Pickup confirmed! ${assignedAlias} can now bring your order.`,
                                );
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Unable to confirm pickup.',
                                  'error',
                                );
                              }
                            }}
                            className="w-full rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                          >
                            {featuredBounty.collectorSubmittedOtp === pickupOtp
                              ? 'Verify OTP & Mark Collected'
                              : 'Confirm Order Picked Up'}
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Collector live location status indicator */}
              {featuredBounty.selectedCollectorId && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                    <MapPin
                      className={`h-4 w-4 ${
                        featuredBounty.collectorLocationOn ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    {featuredBounty.collectorReachedGate
                      ? `${assignedAlias} reached ${featuredBounty.pickupPoint.label} — ready for OTP!`
                      : featuredBounty.collectorLocationOn
                        ? `${assignedAlias} is sharing live location`
                        : `Waiting for ${assignedAlias} to turn on live location`}
                  </span>
                  {featuredBounty.collectorLocationOn && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live GPS
                    </span>
                  )}
                </div>
              )}

              <div className="mt-6">
                <ProgressStepper
                  steps={CUSTOMER_TRACKER_STEPS}
                  currentIndex={getCustomerTrackerStepIndex(
                    featuredBounty.status,
                    applications.length,
                  )}
                />
              </div>

              {/* Customer Actions: Confirm Receipt & Rate / Report Missing Food / Collect Myself */}
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                {featuredBounty.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => void handleSelfCollectFallback()}
                    className="btn-secondary text-xs"
                  >
                    <Footprints className="h-3.5 w-3.5" />
                    Collect It Myself Instead
                  </button>
                )}
                {featuredBounty.selectedCollectorId &&
                  ['assigned', 'heading_to_pickup', 'collected', 'out_for_handover'].includes(
                    featuredBounty.status,
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRatingValue(5);
                        setWasLate(false);
                        setRatingComment('');
                        setRateOpen(true);
                      }}
                      className="btn-primary text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Order Received — Confirm Delivered &amp; Rate
                    </button>
                  )}
                {featuredBounty.selectedCollectorId && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportReason('');
                      setReportOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Report Missing Food
                  </button>
                )}
              </div>
            </div>

            {/* Sealed Package Photo Proof Viewer */}
            {featuredBounty.selectedCollectorId && (
              <div className="card p-5">
                <h3 className="text-sm font-bold text-slate-900">Sealed Package Photo Proof</h3>
                <p className="text-xs text-slate-500">
                  Tamper-evident photos captured by {assignedAlias} at pickup and handover.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <PackagePhotoProof
                    label="Pickup Photo (Main Gate)"
                    subtitle="Sealed bag before leaving gate"
                    kind="pickup"
                    photoUrl={featuredBounty.pickupPhotoUrl}
                  />
                  <PackagePhotoProof
                    label="Handover Photo (Hostel)"
                    subtitle="Seal intact on delivery"
                    kind="handover"
                    photoUrl={featuredBounty.handoverPhotoUrl}
                  />
                </div>
              </div>
            )}

            {/* Anonymous Jumbled Applicant Cards */}
            <div className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">Collector Applications</h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      <EyeOff className="h-3 w-3" />
                      Anonymous &amp; Jumbled
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Names are hidden and requests shuffled to prevent friend rings — pick by rating
                    &amp; pickup count, or collect it yourself.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                  {jumbledApplications.length} total
                </span>
              </div>

              {jumbledApplications.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Waiting for nearby verified collectors"
                  description="Anonymous requests will appear in jumbled order here once students apply."
                />
              ) : (
                <div className="space-y-3">
                  {jumbledApplications.map((app) => (
                    <ApplicantCard
                      key={app.collectorId}
                      application={app}
                      canSelect={featuredBounty.status === 'open'}
                      selecting={selectingId === app.collectorId}
                      onSelect={handleSelectApplicant}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Campus Route + Quick Actions */}
          <div className="space-y-5">
            <CampusRouteMap
              campus={selectedCampus}
              pickup={featuredBounty.pickupPoint}
              handover={featuredBounty.handoverLocation}
              status={featuredBounty.status}
            />

            <div className="card p-5">
              <h3 className="text-sm font-bold text-slate-900">Handover Instructions</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                {featuredBounty.instructions}
              </p>
              {featuredBounty.quickChips.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {featuredBounty.quickChips.map((c) => (
                    <span
                      key={c}
                      className="rounded-full bg-[#FFF4EA] border border-[#FFD8B5] px-2.5 py-1 text-[11px] font-semibold text-[#C2410C]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Package}
          title="No active pickup bounty right now"
          description="Your Collector Dashboard is unlocked! Simulate a new order anytime you can’t walk to the gate."
          action={
            <button type="button" onClick={handleSimulateOrder} className="btn-primary">
              <Plus className="h-4 w-4" />
              Simulate New Order
            </button>
          }
        />
      )}

      {/* Bounty History Table */}
      <BountyHistoryTable bounties={myBounties} />

      {/* Confirm Receipt & Rate Collector Modal */}
      {featuredBounty && (
        <Modal
          open={rateOpen}
          onClose={() => setRateOpen(false)}
          title="Confirm Receipt & Rate Collector"
          subtitle={`Confirm you received ${featuredBounty.orderId} sealed and intact`}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              setConfirming(true);
              try {
                const res = await confirmReceiptAndRate({
                  bountyId: featuredBounty.bountyId,
                  customerUid: user.uid,
                  rating: ratingValue,
                  wasLate,
                  comment: ratingComment,
                });
                showToast(
                  res.rewardCredited
                    ? `Marked Delivered! ₹${res.rewardCredited} cashback sent to ${assignedAlias}’s Bounty Wallet.`
                    : 'Marked Delivered & rating saved!',
                );
                setRateOpen(false);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Unable to confirm receipt.', 'error');
              } finally {
                setConfirming(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-slate-700">Rate {assignedAlias}</p>
              <div className="mt-2 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRatingValue(n)}
                    className="rounded-lg p-1 hover:bg-amber-50"
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star
                      className={`h-7 w-7 ${
                        n <= ratingValue
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={wasLate}
                onChange={(e) => setWasLate(e.target.checked)}
                className="mt-0.5 accent-[#FC8019]"
              />
              <span className="text-slate-700">
                <span className="font-bold">Arrived later than expected</span> — applies a -1★
                lateness rating penalty &amp; reduces reliability score.
              </span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Optional Note
              </label>
              <textarea
                rows={2}
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                placeholder="Fast pickup, seal intact..."
                className="input-field mt-1 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRateOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={confirming} className="btn-primary">
                {confirming
                  ? 'Confirming...'
                  : `Confirm Delivered & Send ₹${featuredBounty.rewardAmount} Cashback`}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Report Missing Food Modal */}
      {featuredBounty && (
        <Modal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          title="Report Missing Food or Tampering"
          subtitle={`Flags ${assignedAlias ?? 'collector'} to Swiggy Admin — can block them from future pickups`}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              setReporting(true);
              try {
                await reportMissingFood({
                  bounty: featuredBounty,
                  customer: user,
                  reason: reportReason,
                });
                showToast('Report submitted to Swiggy Admin for review.', 'info');
                setReportOpen(false);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Unable to submit report.', 'error');
              } finally {
                setReporting(false);
              }
            }}
            className="space-y-4"
          >
            <textarea
              rows={3}
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe missing items, broken seal, or delivery issue..."
              className="input-field resize-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="submit"
                disabled={reporting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <Flag className="h-4 w-4" />
                {reporting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
