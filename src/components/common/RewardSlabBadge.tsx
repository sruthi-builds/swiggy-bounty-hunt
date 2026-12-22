import React from 'react';
import { Sparkles, Scale } from 'lucide-react';

export const RewardSlabBadge: React.FC<{
  amount: number;
  rangeLabel?: string;
  approxWeightKg?: number;
  weightBonus?: number;
  sponsored?: boolean;
}> = ({ amount, rangeLabel, approxWeightKg, weightBonus = 0, sponsored = true }) => (
  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#FFD8B5] bg-[#FFF4EA] px-3.5 py-2.5">
    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FC8019] text-white">
      <Sparkles className="h-4 w-4" />
    </div>
    <div className="flex-1 min-w-[160px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-[#9A3412]">₹{amount} Cashback</span>
        {rangeLabel && (
          <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-[#B45309]">
            Order {rangeLabel}
          </span>
        )}
        {typeof approxWeightKg === 'number' && (
          <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-[#B45309]">
            <Scale className="h-3 w-3" />~{approxWeightKg.toFixed(1)} kg
            {weightBonus > 0 ? ` (+₹${weightBonus})` : ''}
          </span>
        )}
      </div>
      {sponsored && (
        <p className="text-xs text-[#C2410C]/90">
          Your bounty fee: <span className="font-semibold">₹0 (Swiggy Sponsored)</span>
        </p>
      )}
    </div>
  </div>
);
