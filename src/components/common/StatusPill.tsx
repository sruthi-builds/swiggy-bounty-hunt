import React from 'react';
import {
  APPLICATION_STATUS_META,
  BOUNTY_STATUS_META,
  StatusPillTone,
} from '../../config/constants';
import { ApplicationStatus, BountyStatus } from '../../types';

const TONE_CLASSES: Record<StatusPillTone, string> = {
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  orange: 'bg-[#FFF4EA] text-[#C2410C] border-[#FFD8B5]',
  yellow: 'bg-amber-50 text-amber-800 border-amber-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-rose-50 text-rose-700 border-rose-200',
};

const DOT_CLASSES: Record<StatusPillTone, string> = {
  blue: 'bg-sky-500',
  orange: 'bg-[#FC8019]',
  yellow: 'bg-amber-500',
  slate: 'bg-slate-400',
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
};

export const StatusPill: React.FC<{
  status?: BountyStatus;
  applicationStatus?: ApplicationStatus;
  label?: string;
  tone?: StatusPillTone;
  compact?: boolean;
}> = ({ status, applicationStatus, label, tone, compact = false }) => {
  const meta = status
    ? BOUNTY_STATUS_META[status]
    : applicationStatus
      ? APPLICATION_STATUS_META[applicationStatus]
      : { label: label ?? 'Active', tone: tone ?? 'orange' };

  const finalTone = tone ?? meta.tone;
  const finalLabel = label ?? meta.label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${TONE_CLASSES[finalTone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[finalTone]}`} />
      {finalLabel}
    </span>
  );
};
