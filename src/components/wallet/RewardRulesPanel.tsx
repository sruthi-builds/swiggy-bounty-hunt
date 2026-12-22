import React from 'react';
import { ShieldAlert, Ban, CalendarClock, Trophy, Percent, Sparkles } from 'lucide-react';
import { RewardRulesConfig } from '../../types';

export const RewardRulesPanel: React.FC<{ rules: RewardRulesConfig }> = ({ rules }) => {
  const items = [
    {
      icon: Sparkles,
      title: 'Dynamic reward by order value & weight',
      desc: 'Base ₹15–₹75 slab by food subtotal plus +₹5 to +₹20 heavy-bag bonus (capped at ₹100). Customer pays ₹0 fee.',
    },
    {
      icon: Percent,
      title: `Up to ${rules.maxRedemptionPercent}% of eligible order`,
      desc: 'Encourages spending on Swiggy Food & Instamart groceries without ever giving a full order free.',
    },
    {
      icon: CalendarClock,
      title: `${rules.expiryDays}-day rolling expiry`,
      desc: 'Credits must be used within one month of receipt. Earliest-expiring credits redeem first.',
    },
    {
      icon: Trophy,
      title: `Max ${rules.monthlyRewardCap} rewarded pickups / month`,
      desc: 'Fair-usage cap tracked per verified student account across Customer & Collector switches.',
    },
    {
      icon: Ban,
      title: 'Non-transferable credits',
      desc: 'Cashback stays tied to your verified student account and cannot be sent to friends.',
    },
    {
      icon: ShieldAlert,
      title: 'No physical cash withdrawal',
      desc: 'Spend exclusively on Swiggy Food or Swiggy Instamart orders.',
    },
  ];

  return (
    <div className="card p-5">
      <h3 className="text-sm font-bold text-slate-900">Bounty Reward Rules</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Designed for Swiggy Food For Thought Challenge economics
      </p>
      <ul className="mt-4 space-y-3">
        {items.map(({ icon: Icon, title, desc }) => (
          <li key={title} className="flex items-start gap-3">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF4EA] text-[#FC8019]">
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">{title}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">{desc}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
