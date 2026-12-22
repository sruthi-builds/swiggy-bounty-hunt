import React, { useEffect, useMemo, useState } from 'react';
import { Utensils, ShoppingBasket, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';
import { useCloudFunctions } from '../config/firebase';
import {
  applyWalletRedemption,
  subscribeBounties,
  subscribeWallet,
  subscribeWalletTransactions,
} from '../services/dataService';
import { Bounty, WalletSummary, WalletTransaction } from '../types';
import { WalletHeroCard } from '../components/wallet/WalletHeroCard';
import { CartRedemptionCalc } from '../components/wallet/CartRedemptionCalc';
import { RewardRulesPanel } from '../components/wallet/RewardRulesPanel';
import { TransactionTable } from '../components/wallet/TransactionTable';

export const WalletPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const { selectedCampus, rewardRules } = useCampus();
  const { showToast } = useToast();

  const [wallet, setWallet] = useState<WalletSummary>({
    uid: user?.uid ?? '',
    availableBalance: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    expiringSoonAmount: 0,
    nextExpiryDays: null,
    pendingRedemption: 0,
    updatedAt: new Date().toISOString(),
  });
  const [txs, setTxs] = useState<WalletTransaction[]>([]);
  const [bounties, setBounties] = useState<Bounty[]>([]);

  useEffect(() => {
    if (!user) return;
    const u1 = subscribeWallet(user.uid, setWallet);
    const u2 = subscribeWalletTransactions(user.uid, setTxs);
    const u3 = subscribeBounties(selectedCampus.id, setBounties);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [user, selectedCampus.id]);

  const isSparkDerived = !isDemoMode && !useCloudFunctions;
  const derivedTxs = useMemo<WalletTransaction[]>(() => {
    if (!isSparkDerived || !user) return [];
    return bounties
      .filter(
        (b) => b.selectedCollectorId === user.uid && b.status === 'delivered',
      )
      .map((b) => ({
        txId: `credit_${b.bountyId}`,
        uid: user.uid,
        type: 'credit_bounty' as const,
        amount: b.rewardAmount,
        remainingAmount: b.rewardAmount,
        bountyId: b.bountyId,
        orderId: b.orderId,
        description: `Cashback · ${b.restaurantName}${
          b.customerRatingGiven ? ` (${b.customerRatingGiven}★${b.collectorWasLate ? ' · late penalty' : ''})` : ''
        }`,
        status: 'completed' as const,
        expiresAt: new Date(
          new Date(b.deliveredAt ?? b.updatedAt).getTime() + rewardRules.expiryDays * 86_400_000,
        ).toISOString(),
        createdAt: b.deliveredAt ?? b.updatedAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bounties, isSparkDerived, rewardRules.expiryDays, user]);

  const derivedTotal = derivedTxs.reduce((s, t) => s + t.amount, 0);
  const displayWallet: WalletSummary = isSparkDerived
    ? {
        ...wallet,
        availableBalance: Math.max(wallet.availableBalance, derivedTotal),
        totalEarned: Math.max(wallet.totalEarned, derivedTotal),
      }
    : wallet;
  const displayTxs = txs.length > 0 ? txs : derivedTxs;

  const handleApply = async (amount: number, cartValue: number) => {
    if (!user) return;
    try {
      await applyWalletRedemption(
        user.uid,
        amount,
        cartValue,
        rewardRules.maxRedemptionPercent,
      );
      showToast(
        isSparkDerived
          ? `Calculated ₹${amount} discount preview (20% max on ₹${cartValue} cart).`
          : `₹${amount} reserved for your next Swiggy order!`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply credit.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">My Bounty Wallet</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Swiggy-sponsored cashback based on order value &amp; package weight.
        </p>
      </div>

      <WalletHeroCard wallet={displayWallet} />

      {/* Swiggy Food & Instamart Shortcuts */}
      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() =>
            showToast('Swiggy Food shortcut ready — up to 20% credit applies at checkout.', 'info')
          }
          className="card flex items-center justify-between p-4 text-left transition-all hover:border-[#FFD8B5] hover:shadow-elevated"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF4EA] text-[#FC8019]">
              <Utensils className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Swiggy Food</p>
              <p className="text-xs text-slate-500">Redeem up to {rewardRules.maxRedemptionPercent}% on meals</p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() =>
            showToast('Swiggy Instamart shortcut ready — redeem cashback on campus essentials.', 'info')
          }
          className="card flex items-center justify-between p-4 text-left transition-all hover:border-[#FFD8B5] hover:shadow-elevated"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShoppingBasket className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Swiggy Instamart</p>
              <p className="text-xs text-slate-500">Snacks, stationery &amp; hostel groceries</p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {/* Calculator + Rules Panel */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CartRedemptionCalc
            availableBalance={displayWallet.availableBalance}
            maxPercent={rewardRules.maxRedemptionPercent}
            onApply={handleApply}
          />
        </div>
        <RewardRulesPanel rules={rewardRules} />
      </div>

      <TransactionTable transactions={displayTxs} />
    </div>
  );
};
