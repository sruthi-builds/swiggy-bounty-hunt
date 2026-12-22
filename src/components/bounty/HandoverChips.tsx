import React from 'react';
import { QUICK_HANDOVER_CHIPS } from '../../config/constants';

export const HandoverChips: React.FC<{
  selected: string[];
  onToggle: (chip: string) => void;
}> = ({ selected, onToggle }) => (
  <div className="flex flex-wrap gap-2">
    {QUICK_HANDOVER_CHIPS.map((chip) => {
      const isSelected = selected.includes(chip);
      return (
        <button
          key={chip}
          type="button"
          onClick={() => onToggle(chip)}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
            isSelected
              ? 'border-[#FC8019] bg-[#FFF4EA] text-[#C2410C]'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          {chip}
        </button>
      );
    })}
  </div>
);
