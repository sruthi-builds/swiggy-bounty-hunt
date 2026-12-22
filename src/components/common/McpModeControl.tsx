import React, { useEffect, useRef, useState } from 'react';
import { Plug, RefreshCw, ShieldCheck } from 'lucide-react';
import { useSwiggyMcp } from '../../context/SwiggyMcpContext';
import { SwiggyMcpMode } from '../../types';

const MODE_LABELS: Record<SwiggyMcpMode, string> = {
  auto: 'Auto',
  live: 'Live',
  mock: 'Mock',
};

export const McpModeControl: React.FC = () => {
  const { mode, setMode, health, refreshHealth } = useSwiggyMcp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const isLiveReady = Boolean(health?.configured && mode !== 'mock');

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
          isLiveReady
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
        }`}
        title="Swiggy MCP connection mode"
      >
        <Plug className="h-3.5 w-3.5" />
        <span>MCP: {MODE_LABELS[mode]}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-elevated z-40">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-900">Swiggy MCP Adapter</p>
              <p className="text-[11px] text-slate-500">Read-only server-side proxy</p>
            </div>
            <button
              type="button"
              onClick={refreshHealth}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Refresh proxy health"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 flex rounded-xl bg-slate-100 p-0.5">
            {(['auto', 'live', 'mock'] as SwiggyMcpMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  mode === m
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-[11px] text-slate-600 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FC8019]" />
              {health
                ? health.configured
                  ? 'Proxy ready (token set server-side)'
                  : 'Proxy running (no token configured)'
                : 'Proxy unreachable (mock fallback active)'}
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500">
              {mode === 'auto'
                ? 'Tries live Swiggy MCP via proxy and automatically falls back to SNUC mock data.'
                : mode === 'live'
                  ? 'Strict live mode — surfaces errors instead of mock data.'
                  : 'Always serves deterministic SNUC mock data for offline demos.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
