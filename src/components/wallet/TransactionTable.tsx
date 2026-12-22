import React, { useState } from 'react';
import { WalletTransaction } from '../../types';
import { daysUntil, formatINR, formatShortDate } from '../../utils/formatters';
import { StatusPill } from '../common/StatusPill';

type TxFilter = 'all' | 'earned' | 'redeemed' | 'expired';

export const TransactionTable: React.FC<{ transactions: WalletTransaction[] }> = ({
  transactions,
}) => {
  const [filter, setFilter] = useState<TxFilter>('all');

  const filtered = transactions.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'earned') return t.type === 'credit_bounty' && t.status !== 'expired';
    if (filter === 'redeemed') return t.type === 'debit_redemption';
    return t.status === 'expired' || t.type === 'expiry';
  });

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Transaction History</h3>
          <p className="text-xs text-slate-500">Immutable ledger of credits, redemptions &amp; expiries</p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
          {(['all', 'earned', 'redeemed', 'expired'] as TxFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">Description</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-5 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  No transactions match this filter.
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const expDays = tx.expiresAt ? daysUntil(tx.expiresAt) : null;
                return (
                  <tr key={tx.txId} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-800">{tx.description}</p>
                      <p className="text-[11px] text-slate-400">{formatShortDate(tx.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-600">{tx.orderId ?? '—'}</td>
                    <td className="px-4 py-3.5">
                      {tx.status === 'expired' ? (
                        <StatusPill label="Expired / Taken" tone="slate" compact />
                      ) : tx.status === 'applied_to_next_order' ? (
                        <StatusPill label="Reserved" tone="orange" compact />
                      ) : (
                        <StatusPill label="Completed" tone="green" compact />
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {tx.status === 'expired'
                        ? 'Expired'
                        : expDays !== null
                          ? expDays <= 7
                            ? <span className="font-semibold text-amber-700">In {expDays} days</span>
                            : `${expDays}d left`
                          : '—'}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-bold whitespace-nowrap ${
                        tx.amount > 0 ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {tx.amount > 0 ? `+${formatINR(tx.amount)}` : formatINR(tx.amount)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
