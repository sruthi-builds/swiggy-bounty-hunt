import React, { useState, useMemo, useEffect } from 'react';
import { SlidersHorizontal, Sparkles, ArrowRight, Utensils, ShoppingBasket } from 'lucide-react';
import { computeMaxRedeemable } from '../../utils/rewardCalculator';
import { formatINR } from '../../utils/formatters';
import { fetchLiveCart } from '../../services/swiggyMcp';
import { useSwiggyMcp } from '../../context/SwiggyMcpContext';
import { SwiggyCartSummary, SwiggyDataSource, SwiggyVertical } from '../../types';
import { McpSourceBadge } from '../common/McpSourceBadge';

export const CartRedemptionCalc: React.FC<{
  availableBalance: number;
  maxPercent: number;
  onApply: (amount: number, cartValue: number) => Promise<void>;
}> = ({ availableBalance, maxPercent, onApply }) => {
  const { mode } = useSwiggyMcp();
  const [cartValue, setCartValue] = useState(500);
  const [applying, setApplying] = useState(false);
  const [loadingCart, setLoadingCart] = useState<SwiggyVertical | null>(null);
  const [loadedCart, setLoadedCart] = useState<{
    summary: SwiggyCartSummary;
    source: SwiggyDataSource;
    reason?: string;
  } | null>(null);
  const [cartError, setCartError] = useState('');

  const maxRedeemable = useMemo(
    () => computeMaxRedeemable(cartValue, availableBalance, maxPercent),
    [cartValue, availableBalance, maxPercent],
  );
  const [selectedUse, setSelectedUse] = useState<number>(maxRedeemable);

  useEffect(() => {
    setSelectedUse(maxRedeemable);
  }, [maxRedeemable]);

  const effectiveRedeem = Math.min(selectedUse, maxRedeemable);
  const payable = Math.max(0, cartValue - effectiveRedeem);
  const pctLimitValue = Math.floor((cartValue * maxPercent) / 100);

  const handleCartChange = (val: number) => {
    setCartValue(val);
    const nextMax = computeMaxRedeemable(val, availableBalance, maxPercent);
    setSelectedUse(nextMax);
  };

  const handleLoadMcpCart = async (vertical: SwiggyVertical) => {
    setCartError('');
    setLoadingCart(vertical);
    try {
      const res = await fetchLiveCart(vertical, undefined, mode);
      setLoadedCart({
        summary: res.data,
        source: res.source,
        reason: res.fallbackReason,
      });
      handleCartChange(res.data.eligibleCartValue);
    } catch (err) {
      setLoadedCart(null);
      setCartError(err instanceof Error ? err.message : 'Unable to load Swiggy MCP cart.');
    } finally {
      setLoadingCart(null);
    }
  };

  const handleApply = async () => {
    if (effectiveRedeem <= 0) return;
    setApplying(true);
    try {
      await onApply(effectiveRedeem, cartValue);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF4EA] text-[#FC8019]">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Cart Redemption Calculator</h3>
            <p className="text-xs text-slate-500">
              Redeem up to <span className="font-semibold text-slate-700">{maxPercent}%</span> of
              eligible Swiggy cart value
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#FFF4EA] border border-[#FFD8B5] px-2.5 py-1 text-[11px] font-bold text-[#C2410C]">
          Max {formatINR(maxRedeemable)}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
        <span className="text-[11px] font-semibold text-slate-500">Sync cart via Swiggy MCP:</span>
        <button
          type="button"
          disabled={loadingCart !== null}
          onClick={() => handleLoadMcpCart('food')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#FFD8B5] hover:bg-[#FFF4EA] hover:text-[#C2410C] disabled:opacity-50"
        >
          <Utensils className="h-3.5 w-3.5" />
          {loadingCart === 'food' ? 'Loading...' : 'Food Cart'}
        </button>
        <button
          type="button"
          disabled={loadingCart !== null}
          onClick={() => handleLoadMcpCart('instamart')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
        >
          <ShoppingBasket className="h-3.5 w-3.5" />
          {loadingCart === 'instamart' ? 'Loading...' : 'Instamart Cart'}
        </button>
        {loadedCart && (
          <McpSourceBadge source={loadedCart.source} reason={loadedCart.reason} />
        )}
      </div>

      {cartError && (
        <p className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {cartError}
        </p>
      )}

      {loadedCart && (
        <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-800">{loadedCart.summary.storeName}</span>
            <span className="text-[11px] font-medium text-slate-500">
              {loadedCart.summary.items.length} items · Subtotal{' '}
              <span className="font-bold text-slate-800">
                {formatINR(loadedCart.summary.eligibleCartValue)}
              </span>
            </span>
          </div>
          {loadedCart.reason && loadedCart.source === 'mock_fallback' && (
            <p className="mt-1 text-[10px] text-amber-700">Note: {loadedCart.reason}</p>
          )}
        </div>
      )}

      <div className="mt-5 space-y-5">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="cart-slider" className="font-semibold text-slate-700">
              Eligible Cart Value
            </label>
            <span className="text-base font-extrabold text-slate-900">{formatINR(cartValue)}</span>
          </div>
          <input
            id="cart-slider"
            type="range"
            min={150}
            max={2000}
            step={1}
            value={cartValue}
            onChange={(e) => handleCartChange(Number(e.target.value))}
            className="swiggy-slider mt-3 w-full"
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
            <span>₹150</span>
            <span>₹{pctLimitValue} ({maxPercent}% limit)</span>
            <span>₹2,000</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
          <div>
            <p className="text-[11px] text-slate-500">Cart Total</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">{formatINR(cartValue)}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#C2410C]">Bounty Credit</p>
            <p className="mt-0.5 text-sm font-bold text-[#C2410C]">
              -{formatINR(effectiveRedeem)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-emerald-700">You Pay</p>
            <p className="mt-0.5 text-sm font-extrabold text-emerald-700">{formatINR(payable)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-[#FC8019]" />
            <span>Earliest-expiring credits are used first (FIFO).</span>
          </div>
          <button
            type="button"
            disabled={effectiveRedeem <= 0 || applying}
            onClick={handleApply}
            className="btn-primary w-full sm:w-auto"
          >
            {applying ? 'Applying...' : `Apply ${formatINR(effectiveRedeem)} to Next Order`}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
