import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Sliders,
  Gauge,
  Check,
  X,
  Save,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';
import {
  resolveDispute,
  reviewVerificationRequest,
  subscribeAdminData,
  subscribeBounties,
  toggleCollectorBlock,
  updateRewardRules,
} from '../services/dataService';
import { AdminUserCapRow, Bounty, Dispute, RewardSlab, VerificationRequest } from '../types';
import { StatusPill } from '../components/common/StatusPill';
import { KpiCard } from '../components/common/KpiCard';
import { formatSlabRange, getActiveSlabs, WEIGHT_BONUS_TIERS } from '../utils/rewardCalculator';

export const AdminDashboardPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const { selectedCampus, rewardRules } = useCampus();
  const { showToast } = useToast();

  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [caps, setCaps] = useState<AdminUserCapRow[]>([]);
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [slabsDraft, setSlabsDraft] = useState<RewardSlab[]>(() => getActiveSlabs(rewardRules));
  const [capDraft, setCapDraft] = useState(rewardRules.monthlyRewardCap);
  const [maxPctDraft, setMaxPctDraft] = useState(rewardRules.maxRedemptionPercent);
  const [expiryDraft, setExpiryDraft] = useState(rewardRules.expiryDays);
  const [savingRules, setSavingRules] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setSlabsDraft(getActiveSlabs(rewardRules));
    setCapDraft(rewardRules.monthlyRewardCap);
    setMaxPctDraft(rewardRules.maxRedemptionPercent);
    setExpiryDraft(rewardRules.expiryDays);
  }, [rewardRules]);

  const isAdmin = user?.role === 'admin' || isDemoMode;

  useEffect(() => {
    if (!isAdmin) return;
    const u1 = subscribeAdminData(selectedCampus.id, (data) => {
      setVerifications(data.verifications);
      setDisputes(data.disputes);
      setCaps(data.caps);
    });
    const u2 = subscribeBounties(selectedCampus.id, setBounties);
    return () => {
      u1();
      u2();
    };
  }, [selectedCampus.id, isAdmin]);

  const effectiveCaps = caps.map((row) => {
    const deliveredForStudent = bounties.filter(
      (b) => b.selectedCollectorId === row.uid && b.status === 'delivered',
    );
    const earned = deliveredForStudent.reduce((sum, b) => sum + b.rewardAmount, 0);
    const rated = deliveredForStudent.filter((b) => typeof b.customerRatingGiven === 'number');
    const avgRating =
      rated.length > 0
        ? (rated.reduce((s, b) => s + (b.customerRatingGiven ?? 5), 0) / rated.length).toFixed(1)
        : null;
    const capLimit = rewardRules.monthlyRewardCap || row.capLimit;
    return {
      ...row,
      rewardedCount: Math.max(row.rewardedCount, deliveredForStudent.length),
      capLimit,
      earned,
      avgRating,
    };
  });
  const deliveredBounties = bounties.filter((b) => b.status === 'delivered');
  const pendingVerifications = verifications.filter((v) => v.status === 'pending');
  const openDisputes = disputes.filter((d) => d.status !== 'resolved');
  const nearCapCount = effectiveCaps.filter((c) => c.rewardedCount >= c.capLimit - 2).length;

  const handleReview = async (req: VerificationRequest, decision: 'approved' | 'rejected') => {
    await reviewVerificationRequest(req.id, req.uid, decision, user?.uid ?? 'admin');
    showToast(`${req.studentName} marked as ${decision}.`);
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    try {
      await updateRewardRules(
        slabsDraft,
        capDraft,
        maxPctDraft,
        expiryDraft,
        user?.uid ?? 'admin',
      );
      showToast('Reward slabs, weight tiers & caps updated live across the campus!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save rules.', 'error');
    } finally {
      setSavingRules(false);
    }
  };

  const handleToggleBlock = async (targetUid: string, blocked: boolean, label: string, reason?: string) => {
    try {
      await toggleCollectorBlock({ targetUid, blocked, reason });
      showToast(
        blocked
          ? `${label} blocked from further collections.`
          : `${label} unblocked and restored.`,
        blocked ? 'info' : 'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update collector status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Admin Oversight Console
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {selectedCampus.name} · Verification queue, disputes, slab config &amp; monthly cap
            monitor
          </p>
        </div>
        {user?.role !== 'admin' && isDemoMode && (
          <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            Unlocked in Local Demo Mode (production enforces admin role)
          </span>
        )}
      </div>

      {!isAdmin ? (
        <div className="card p-8 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">Admin access required</p>
          <p className="mt-1 text-xs text-slate-500">
            Sign in with a campus administrator account to manage verification and slabs.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Pending Verifications"
              value={pendingVerifications.length}
              sublabel="Student ID review queue"
              icon={ShieldCheck}
              accent="amber"
            />
            <KpiCard
              label="Active Disputes"
              value={openDisputes.length}
              sublabel="Awaiting admin resolution"
              icon={AlertTriangle}
              accent="orange"
            />
            <KpiCard
              label="Monthly Cap Policy"
              value={`${rewardRules.monthlyRewardCap} / mo`}
              sublabel="Rewarded pickups per student"
              icon={Sliders}
              accent="sky"
            />
            <KpiCard
              label="Students Near Cap"
              value={nearCapCount}
              sublabel="Within 2 pickups of limit"
              icon={Gauge}
              accent="emerald"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Campus Verification Queue */}
            <div className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Campus Verification Queue</h2>
              <p className="text-xs text-slate-500">
                Approve verified SNU Chennai IDs before they can publish or collect orders.
              </p>

              <div className="mt-4 space-y-3">
                {verifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">Queue is empty.</p>
                ) : (
                  verifications.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-slate-900">{req.studentName}</p>
                            <StatusPill
                              label={
                                req.status === 'pending'
                                  ? 'Pending Approval'
                                  : req.status === 'approved'
                                    ? 'Completed'
                                    : 'Expired / Taken'
                              }
                              tone={
                                req.status === 'pending'
                                  ? 'yellow'
                                  : req.status === 'approved'
                                    ? 'green'
                                    : 'slate'
                              }
                              compact
                            />
                          </div>
                          <p className="text-xs text-slate-500">
                            {req.email} · {req.studentId} · {req.hostelBlock}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-600">{req.idCardNote}</p>
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReview(req, 'approved')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReview(req, 'rejected')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Reward Slabs & Weight Config */}
            <div className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Reward Slabs &amp; Weight Config
                  </h2>
                  <p className="text-xs text-slate-500">
                    Base cashback by food value plus heavy-bag weight bonus (max ₹100).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingRules}
                  onClick={handleSaveRules}
                  className="btn-primary px-3 py-1.5 text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingRules ? 'Saving...' : 'Save Rules'}
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {slabsDraft.map((slab, idx) => (
                  <div
                    key={slab.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <span className="text-xs font-semibold text-slate-700">
                      Order {formatSlabRange(slab)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={slab.rewardAmount}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSlabsDraft((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, rewardAmount: val } : s)),
                          );
                        }}
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-xl border border-[#FFD8B5] bg-[#FFF4EA]/70 px-3 py-2 text-[11px] text-[#9A3412]">
                <span className="font-bold">Weight Bonus:</span>{' '}
                {WEIGHT_BONUS_TIERS.map(
                  (t) => `${t.label.split(' ')[0]} ${t.bonus > 0 ? `+₹${t.bonus}` : '₹0'}`,
                ).join(' · ')}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Monthly Cap
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={capDraft}
                    onChange={(e) => setCapDraft(Number(e.target.value))}
                    className="input-field mt-1 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Max Redeem (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={maxPctDraft}
                    onChange={(e) => setMaxPctDraft(Number(e.target.value))}
                    className="input-field mt-1 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Expiry (Days)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={expiryDraft}
                    onChange={(e) => setExpiryDraft(Number(e.target.value))}
                    className="input-field mt-1 py-1.5 text-xs font-bold"
                  />
                </div>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                Last-minute cutoff: <span className="font-semibold text-slate-700">5 minutes</span>{' '}
                before arrival · Valid on Swiggy Food &amp; Instamart · Non-transferable.
              </p>
            </div>
          </div>

          {/* Disputes & Monthly Cap Monitoring */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Disputed Bounty Oversight</h2>
              <div className="mt-4 space-y-3">
                {disputes.map((d) => {
                  const linkedBounty = bounties.find((b) => b.bountyId === d.bountyId);
                  const reportedCollectorId = linkedBounty?.selectedCollectorId ?? null;
                  const collectorRow = reportedCollectorId
                    ? caps.find((c) => c.uid === reportedCollectorId)
                    : null;
                  const collectorAlreadyBlocked = Boolean(collectorRow?.isBlocked);
                  return (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {d.orderId}
                        </span>
                        <StatusPill
                          label={d.status === 'resolved' ? 'Completed' : 'Pending Approval'}
                          tone={d.status === 'resolved' ? 'green' : 'yellow'}
                          compact
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-700">{d.reason}</p>
                      <p className="mt-1 text-[11px] text-slate-500">Raised by {d.raisedByName}</p>
                      {d.resolutionNote && d.status === 'resolved' && (
                        <p className="mt-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] text-emerald-800">
                          <span className="font-semibold">Resolution:</span> {d.resolutionNote}
                        </p>
                      )}
                      {d.status !== 'resolved' && (
                        <div className="mt-2.5 space-y-2">
                          <input
                            type="text"
                            value={resolutionNotes[d.id] ?? ''}
                            onChange={(e) =>
                              setResolutionNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                            }
                            placeholder="Enter resolution note (e.g., confirmed missing item)..."
                            className="input-field py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const note =
                                  (resolutionNotes[d.id] ?? '').trim() ||
                                  'Verified with customer & collector and closed.';
                                await resolveDispute(d.id, note);
                                showToast(`Dispute for ${d.orderId} resolved.`);
                              }}
                              className="btn-soft px-3 py-1.5 text-xs"
                            >
                              Mark Resolved
                            </button>
                            {reportedCollectorId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleBlock(
                                    reportedCollectorId,
                                    !collectorAlreadyBlocked,
                                    collectorRow?.displayName ?? 'Collector',
                                    `Blocked following report on ${d.orderId}: ${d.reason}`,
                                  )
                                }
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  collectorAlreadyBlocked
                                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-rose-600 text-white hover:bg-rose-700'
                                }`}
                              >
                                {collectorAlreadyBlocked ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Unblock Collector
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3.5 w-3.5" />
                                    Block Collector
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-bold text-slate-900">Monthly Cap Monitoring</h2>
                <p className="text-xs text-slate-500">Per-student rewarded pickup utilization</p>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Usage</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {effectiveCaps.map((row) => {
                    const ratio = Math.min(100, Math.round((row.rewardedCount / row.capLimit) * 100));
                    return (
                      <tr key={row.uid}>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-800">{row.displayName}</p>
                          <p className="text-[11px] text-slate-500">
                            {row.studentId}
                            {row.earned > 0 ? ` · ₹${row.earned} earned` : ''}
                            {row.avgRating ? ` · ★ ${row.avgRating}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">
                              {row.rewardedCount}/{row.capLimit}
                            </span>
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  ratio >= 90 ? 'bg-rose-500' : 'bg-[#FC8019]'
                                }`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <StatusPill
                              label={
                                row.isBlocked
                                  ? 'Blocked'
                                  : row.rewardedCount >= row.capLimit
                                    ? 'Cap Reached'
                                    : 'Eligible'
                              }
                              tone={
                                row.isBlocked || row.rewardedCount >= row.capLimit
                                  ? 'red'
                                  : 'green'
                              }
                              compact
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleBlock(
                                  row.uid,
                                  !row.isBlocked,
                                  row.displayName,
                                )
                              }
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                row.isBlocked
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                              }`}
                            >
                              {row.isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Completed Deliveries Log */}
          {deliveredBounties.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Completed Deliveries ({deliveredBounties.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live customer-confirmed orders, collector ratings &amp; fixed cashback credited
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Route</th>
                      <th className="px-4 py-2.5">Rating</th>
                      <th className="px-5 py-2.5 text-right">Cashback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deliveredBounties.slice(0, 10).map((b) => (
                      <tr key={b.bountyId}>
                        <td className="px-5 py-3">
                          <p className="font-mono font-bold text-slate-800">{b.orderId}</p>
                          <p className="text-[11px] text-slate-500">{b.restaurantName}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {b.pickupPoint.label} → {b.handoverLocation.label}
                        </td>
                        <td className="px-4 py-3 font-semibold text-amber-700">
                          {typeof b.customerRatingGiven === 'number'
                            ? `★ ${b.customerRatingGiven}.0${b.collectorWasLate ? ' (late)' : ''}`
                            : 'Confirmed'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <StatusPill label={`+₹${b.rewardAmount}`} tone="green" compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
