import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Shield, Wallet, RefreshCw, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DEMO_USERS } from '../../scripts/seedDemoData';
import { resetLocalDemoData } from '../../services/dataService';
import { useToast } from '../../context/ToastContext';

export const ProfileMenu: React.FC = () => {
  const { user, isDemoMode, switchDemoPersona, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!user) return null;

  const initials = user.displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-left transition-colors hover:bg-slate-50"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FC8019] text-xs font-bold text-white">
          {initials}
        </div>
        <div className="hidden md:block">
          <p className="max-w-[110px] truncate text-xs font-semibold text-slate-900">
            {user.displayName.split(' ')[0]}
          </p>
          <p className="text-[10px] text-slate-500">{user.studentId}</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated z-40">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-slate-900">{user.displayName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <p className="mt-1 text-[11px] font-medium text-slate-500">{user.hostelBlock}</p>
          </div>

          <div className="p-1.5">
            <Link
              to="/wallet"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Wallet className="h-4 w-4 text-[#FC8019]" />
              My Bounty Wallet
            </Link>
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Shield className="h-4 w-4 text-slate-500" />
              Admin Dashboard
            </Link>
          </div>

          {isDemoMode && (
            <div className="border-t border-slate-100 bg-slate-50/70 p-2">
              <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Switch Demo Account
              </p>
              {[
                { uid: DEMO_USERS.student, label: 'Ananya Reddy (Customer)' },
                { uid: DEMO_USERS.collectorA, label: 'Arjun Karthik (Collector)' },
                { uid: DEMO_USERS.collectorB, label: 'Divya S. (Collector)' },
                { uid: DEMO_USERS.admin, label: 'Meera Nair (Admin)' },
              ].map((p) => (
                <button
                  key={p.uid}
                  type="button"
                  onClick={() => {
                    switchDemoPersona(p.uid);
                    setOpen(false);
                    showToast(`Switched demo account to ${p.label}`, 'info');
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                    user.uid === p.uid
                      ? 'bg-[#FFF4EA] text-[#C2410C]'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{p.label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  resetLocalDemoData();
                  setOpen(false);
                  showToast('Demo data reset to initial SNUC seed.', 'info');
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset Demo Data
              </button>
            </div>
          )}

          <div className="border-t border-slate-100 p-1.5">
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await signOut();
                navigate('/auth');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
