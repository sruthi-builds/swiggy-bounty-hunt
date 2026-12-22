import React from 'react';
import { Radio, Database } from 'lucide-react';
import { SwiggyDataSource } from '../../types';

export const McpSourceBadge: React.FC<{
  source: SwiggyDataSource;
  reason?: string;
}> = ({ source, reason }) => {
  if (source === 'mcp_live') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
        title="Returned live from Swiggy MCP via server-side proxy"
      >
        <Radio className="h-3 w-3" />
        Live Swiggy MCP
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
      title={reason || 'Using campus-safe mock fallback data'}
    >
      <Database className="h-3 w-3" />
      Mock Fallback
    </span>
  );
};
