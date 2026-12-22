import React from 'react';
import { ShieldCheck, Clock, AlertTriangle } from 'lucide-react';
import { VerificationStatus } from '../../types';

export const VerificationBadge: React.FC<{ status: VerificationStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  if (status === 'verified') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        Verified Student
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-800 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Clock className="h-3.5 w-3.5" />
        Verification Pending
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 font-semibold text-slate-600 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <AlertTriangle className="h-3.5 w-3.5" />
      Unverified
    </span>
  );
};
