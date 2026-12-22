import React from 'react';
import { Wallet, TrendingUp, ShoppingBag, ClockAlert } from 'lucide-react';
import { WalletSummary } from '../../types';
import { formatINR } from '../../utils/formatters';

export const WalletHeroCard: React.FC<{ wallet: WalletSummary }> = ({ wallet }) => (
  <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#FC8019] via-[#F97316] to-[#EA580C] p-6 text-white shadow-elevated">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
          <Wallet className="h-3.5 w-3.5" />
          Swiggy Bounty Wallet
        </div>
        <p className="mt-4 text-xs font-medium uppercase tracking-wider text-orange-100">
          Available Balance
        </p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight">
          {formatINR(wallet.availableBalance)}
        </p>
        {wallet.pendingRedemption > 0 && (
          <p className="mt-1.5 inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
            {formatINR(wallet.pendingRedemption)} reserved for your next order
          </p>
        )}
      </div>

      {wallet.expiringSoonAmount > 0 && (
        <div className="rounded-2xl border border-white/25 bg-white/15 px-4 py-3 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-100">
            <ClockAlert className="h-4 w-4" />
            Expiring in {wallet.nextExpiryDays ?? 5} days
          </div>
          <p className="mt-1 text-xl font-extrabold">{formatINR(wallet.expiringSoonAmount)}</p>
          <p className="text-[11px] text-orange-100">Use on Swiggy Food or Instamart</p>
        </div>
      )}
    </div>

    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="rounded-2xl bg-white/15 p-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-orange-100">
          <TrendingUp className="h-3.5 w-3.5" />
          Total Earned
        </div>
        <p className="mt-1 text-lg font-bold">{formatINR(wallet.totalEarned)}</p>
      </div>
      <div className="rounded-2xl bg-white/15 p-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-orange-100">
          <ShoppingBag className="h-3.5 w-3.5" />
          Redeemed
        </div>
        <p className="mt-1 text-lg font-bold">{formatINR(wallet.totalRedeemed)}</p>
      </div>
      <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white/15 p-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-orange-100">
          <ClockAlert className="h-3.5 w-3.5" />
          Expiring Soon
        </div>
        <p className="mt-1 text-lg font-bold">{formatINR(wallet.expiringSoonAmount)}</p>
      </div>
    </div>
  </div>
);
