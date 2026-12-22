import React from 'react';
import { Star, ShieldCheck, Clock, PackageCheck, EyeOff } from 'lucide-react';
import { BountyApplication } from '../../types';
import { StatusPill } from '../common/StatusPill';
import { getAnonymousCollectorAlias } from '../../utils/anonymize';

export const ApplicantCard: React.FC<{
  application: BountyApplication;
  canSelect: boolean;
  selecting: boolean;
  onSelect: (collectorId: string) => void;
}> = ({ application, canSelect, selecting, onSelect }) => {
  const { collectorSnapshot: c, etaMinutes, note, status, bountyId, collectorId } = application;
  // Strictly anonymous per Bounty Hunt spec (prevents friend rings & protects privacy)
  const alias = getAnonymousCollectorAlias(bountyId, collectorId);
  const badgeCode = alias.replace('Collector #', '');

  return (
    <div
      className={`rounded-2xl border p-4 transition-all ${
        status === 'accepted'
          ? 'border-[#FFD8B5] bg-[#FFF4EA]/60'
          : status === 'expired'
            ? 'border-slate-200 bg-slate-50/70 opacity-75'
            : 'border-slate-200 bg-white hover:border-[#FFD8B5]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white font-mono">
            {badgeCode}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-900">{alias}</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                <EyeOff className="h-3 w-3" />
                Anonymous
              </span>
              <StatusPill applicationStatus={status} compact />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <Star
                  className={`h-3.5 w-3.5 ${
                    c.ratingCount > 0 ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
                {c.ratingCount > 0 ? `${c.ratingAvg.toFixed(1)} (${c.ratingCount})` : 'New (0)'}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <PackageCheck className="h-3.5 w-3.5 text-[#FC8019]" />
                {c.completedAsCollector} picked
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                {c.reliabilityScore}% reliable
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                ~{etaMinutes} min ETA
              </span>
            </div>
            {note && <p className="mt-2 text-xs text-slate-600 italic">“{note}”</p>}
          </div>
        </div>

        {canSelect && status === 'pending' && (
          <button
            type="button"
            disabled={selecting}
            onClick={() => onSelect(application.collectorId)}
            className="btn-primary shrink-0 px-3.5 py-2 text-xs"
          >
            {selecting ? 'Selecting...' : `Select ${alias}`}
          </button>
        )}
      </div>
    </div>
  );
};
