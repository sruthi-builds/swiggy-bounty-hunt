import React from 'react';
import { Bounty } from '../../types';
import { StatusPill } from '../common/StatusPill';
import { formatINR, formatShortDate } from '../../utils/formatters';
import { getAnonymousCollectorAlias } from '../../utils/anonymize';

export const BountyHistoryTable: React.FC<{ bounties: Bounty[] }> = ({ bounties }) => (
  <div className="card overflow-hidden">
    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
      <h3 className="text-sm font-bold text-slate-900">Bounty History</h3>
      <span className="text-xs font-medium text-slate-500">{bounties.length} records</span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-5 py-3">Order</th>
            <th className="px-4 py-3">Route</th>
            <th className="px-4 py-3">Collector</th>
            <th className="px-4 py-3">Order Value</th>
            <th className="px-4 py-3">Reward</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-5 py-3 text-right">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {bounties.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                No bounties yet. Create one from an active order to get started!
              </td>
            </tr>
          ) : (
            bounties.map((b) => (
              <tr key={b.bountyId} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5">
                  <p className="font-mono font-bold text-slate-800">{b.orderId}</p>
                  <p className="text-[11px] text-slate-500">{b.restaurantName}</p>
                </td>
                <td className="px-4 py-3.5 font-medium text-slate-700">
                  {b.pickupPoint.shortLabel ?? b.pickupPoint.label} →{' '}
                  {b.handoverLocation.label}
                </td>
                <td className="px-4 py-3.5 text-slate-600 font-mono">
                  {b.selectedCollectorId
                    ? getAnonymousCollectorAlias(b.bountyId, b.selectedCollectorId)
                    : '—'}
                </td>
                <td className="px-4 py-3.5 font-semibold text-slate-800">
                  {formatINR(b.prepaidAmount)}
                </td>
                <td className="px-4 py-3.5 font-bold text-[#C2410C]">
                  ₹{b.rewardAmount}
                </td>
                <td className="px-4 py-3.5">
                  <StatusPill status={b.status} compact />
                </td>
                <td className="px-5 py-3.5 text-right text-slate-500 whitespace-nowrap">
                  {formatShortDate(b.createdAt)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </div>
);
