import React from 'react';
import { MapPin, Clock, Sparkles, ArrowRight, Scale } from 'lucide-react';
import { Bounty } from '../../types';
import { StatusPill } from '../common/StatusPill';
import { formatRelativeTime } from '../../utils/formatters';
import { estimateOrderWeightKg } from '../../utils/rewardCalculator';

export const AvailableBountyCard: React.FC<{
  bounty: Bounty;
  alreadyApplied: boolean;
  isOwnBounty: boolean;
  capReached: boolean;
  isBlocked?: boolean;
  onApply: (bounty: Bounty) => void;
}> = ({ bounty, alreadyApplied, isOwnBounty, capReached, isBlocked = false, onApply }) => (
  <div className="card p-4 transition-all hover:border-[#FFD8B5] hover:shadow-elevated">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
            {bounty.orderId}
          </span>
          <StatusPill status={bounty.status} compact />
          {bounty.lastCancelReason && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              Reopened
            </span>
          )}
          <span className="text-[11px] text-slate-400">
            {formatRelativeTime(bounty.createdAt)}
          </span>
        </div>

        <h4 className="mt-2 text-sm font-bold text-slate-900">{bounty.restaurantName}</h4>
        <p className="mt-0.5 truncate text-xs text-slate-500">{bounty.itemSummary}</p>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
            <MapPin className="h-3.5 w-3.5 text-[#FC8019]" />
            {bounty.pickupPoint.label}
            <ArrowRight className="h-3 w-3 text-slate-400" />
            {bounty.handoverLocation.label}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            {bounty.handoverLocation.distanceMeters}m · ~{bounty.handoverLocation.walkMins} min walk
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Scale className="h-3.5 w-3.5 text-[#FC8019]" />~
            {estimateOrderWeightKg(bounty.itemSummary, bounty.prepaidAmount).toFixed(1)} kg
          </span>
        </div>

        {bounty.quickChips.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {bounty.quickChips.map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
              >
                {chip}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col items-end gap-2 shrink-0">
        <div className="rounded-xl border border-[#FFD8B5] bg-[#FFF4EA] px-3 py-1.5 text-right">
          <div className="flex items-center gap-1 text-sm font-extrabold text-[#9A3412]">
            <Sparkles className="h-3.5 w-3.5 text-[#FC8019]" />
            ₹{bounty.rewardAmount}
          </div>
          <p className="text-[10px] font-semibold text-[#C2410C]">Swiggy Cashback</p>
        </div>

        {isOwnBounty ? (
          <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">
            Your Order
          </span>
        ) : alreadyApplied ? (
          <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
            Applied · Pending
          </span>
        ) : isBlocked ? (
          <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">
            Account Blocked
          </span>
        ) : (
          <button
            type="button"
            disabled={capReached}
            onClick={() => onApply(bounty)}
            className="btn-primary px-3.5 py-2 text-xs"
          >
            {capReached ? 'Cap 10/10 Hit' : 'Apply to Collect'}
          </button>
        )}
      </div>
    </div>
  </div>
);
