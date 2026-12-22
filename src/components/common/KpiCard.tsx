import React from 'react';
import { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  accent?: 'orange' | 'emerald' | 'sky' | 'slate' | 'amber';
  progress?: { current: number; max: number };
}

const ACCENT_BG: Record<NonNullable<KpiCardProps['accent']>, string> = {
  orange: 'bg-[#FFF4EA] text-[#FC8019]',
  emerald: 'bg-emerald-50 text-emerald-600',
  sky: 'bg-sky-50 text-sky-600',
  slate: 'bg-slate-100 text-slate-600',
  amber: 'bg-amber-50 text-amber-600',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = 'orange',
  progress,
}) => {
  const pct = progress ? Math.min(100, Math.round((progress.current / Math.max(1, progress.max)) * 100)) : 0;

  return (
    <div className="card p-5 transition-shadow hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ACCENT_BG[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {progress && (
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-[#FC8019]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
