import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag, Bike, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCampus } from '../../context/CampusContext';
import { subscribeBounties } from '../../services/dataService';
import { ActiveMode, Bounty } from '../../types';

const PENDING_CUSTOMER_STATUSES = [
  'open',
  'assigned',
  'heading_to_pickup',
  'collected',
  'out_for_handover',
];

export const RoleSwitcher: React.FC = () => {
  const { user, switchMode } = useAuth();
  const { selectedCampus } = useCampus();
  const navigate = useNavigate();
  const [bounties, setBounties] = useState<Bounty[]>([]);

  useEffect(() => {
    if (!user) return;
    return subscribeBounties(selectedCampus.id, setBounties);
  }, [user, selectedCampus.id]);

  if (!user) return null;
  const active = user.activeMode;
  const collectorLocked = bounties.some(
    (b) => b.customerId === user.uid && PENDING_CUSTOMER_STATUSES.includes(b.status),
  );

  const handleSelect = async (mode: ActiveMode) => {
    await switchMode(mode);
    navigate(mode === 'customer' ? '/customer' : '/collector');
  };

  return (
    <div
      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5"
      role="group"
      aria-label="Switch between Customer and Collector mode"
    >
      <button
        type="button"
        onClick={() => handleSelect('customer')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
          active === 'customer'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        <ShoppingBag className={`h-3.5 w-3.5 ${active === 'customer' ? 'text-[#FC8019]' : ''}`} />
        <span className="hidden sm:inline">Customer</span>
      </button>
      <button
        type="button"
        onClick={() => handleSelect('collector')}
        title={
          collectorLocked
            ? 'Collector Dashboard is locked while your own food order is pending'
            : 'Switch to Collector Mode'
        }
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
          active === 'collector'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        {collectorLocked ? (
          <Lock className="h-3.5 w-3.5 text-amber-600" />
        ) : (
          <Bike className={`h-3.5 w-3.5 ${active === 'collector' ? 'text-[#FC8019]' : ''}`} />
        )}
        <span className="hidden sm:inline">Collector</span>
      </button>
    </div>
  );
};
