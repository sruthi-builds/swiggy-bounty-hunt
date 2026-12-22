import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { MapPin, Search, Flame, Wallet, LayoutDashboard, Shield, PackageCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCampus } from '../../context/CampusContext';
import { VerificationBadge } from '../common/VerificationBadge';
import { McpModeControl } from '../common/McpModeControl';
import { RoleSwitcher } from './RoleSwitcher';
import { NotificationBell } from './NotificationBell';
import { ProfileMenu } from './ProfileMenu';

export const TopNavBar: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const { campuses, selectedCampus, setSelectedCampusId, searchQuery, setSearchQuery } =
    useCampus();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      {isDemoMode && (
        <div className="bg-[#FFF4EA] border-b border-[#FFD8B5] px-4 py-1 text-center text-[11px] font-medium text-[#9A3412]">
          <span className="font-bold">Local Demo Mode:</span> Add your shared Firebase keys to{' '}
          <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[10px]">.env.local</code>{' '}
          for live multi-laptop Firestore sync. Changes persist across browser tabs here.
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Swiggy + Bounty Hunt Mark & Campus Selector */}
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/customer" className="flex items-center gap-2 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FC8019] text-white shadow-sm">
              <Flame className="h-5 w-5 fill-white" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  Swiggy
                </span>
                <span className="rounded-md bg-[#FFF4EA] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#C2410C] border border-[#FFD8B5]">
                  Bounty Hunt
                </span>
              </div>
              <p className="text-[10px] font-medium text-slate-500">Campus Pickup Network</p>
            </div>
          </Link>

          <div className="hidden lg:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#FC8019] shrink-0" />
            <select
              value={selectedCampus.id}
              onChange={(e) => setSelectedCampusId(e.target.value)}
              className="max-w-[175px] truncate bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
              aria-label="Select campus"
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Center: Search */}
        <div className="hidden md:flex flex-1 min-w-[190px] max-w-xs lg:max-w-sm items-center relative">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search orders or hostels..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#FC8019] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FC8019]/15"
          />
        </div>

        {/* Right: Role Switcher, MCP Control, Badge, Notifications, Profile */}
        <div className="flex items-center gap-2 shrink-0">
          <McpModeControl />
          <RoleSwitcher />
          {user && (
            <div className="hidden 2xl:block">
              <VerificationBadge status={user.verifiedStatus} compact />
            </div>
          )}
          <NotificationBell />
          <ProfileMenu />
        </div>
      </div>

      {/* Sub-navigation bar */}
      <nav className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1.5 sm:px-6">
        {[
          {
            to: isDemoMode ? '/orders/SWG12345/choice' : '/orders/new/choice',
            label: 'Collection Choice',
            icon: PackageCheck,
          },
          { to: '/customer', label: 'Customer Dashboard', icon: LayoutDashboard },
          { to: '/collector', label: 'Collector Dashboard', icon: Flame },
          { to: '/wallet', label: 'My Bounty Wallet', icon: Wallet },
          { to: '/admin', label: 'Admin', icon: Shield },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-[#FFF4EA] text-[#C2410C]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
};
