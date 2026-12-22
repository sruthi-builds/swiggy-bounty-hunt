import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  key: string;
  label: string;
}

export const ProgressStepper: React.FC<{
  steps: readonly StepItem[];
  currentIndex: number;
}> = ({ steps, currentIndex }) => {
  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="flex min-w-[420px] items-center">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const isLast = idx === steps.length - 1;

          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1.5 text-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-all ${
                    isCompleted
                      ? 'border-[#FC8019] bg-[#FC8019] text-white'
                      : isCurrent
                        ? 'border-[#FC8019] bg-[#FFF4EA] text-[#C2410C] ring-4 ring-[#FC8019]/15'
                        : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4 stroke-[2.5]" /> : idx + 1}
                </div>
                <span
                  className={`max-w-[92px] text-[11px] font-semibold leading-tight ${
                    isCurrent
                      ? 'text-[#C2410C]'
                      : isCompleted
                        ? 'text-slate-800'
                        : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {!isLast && (
                <div className="mx-1.5 mb-5 h-0.5 flex-1 rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#FC8019] transition-all duration-300"
                    style={{ width: idx < currentIndex ? '100%' : '0%' }}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
