import React from 'react';
import { Navigation, Clock, MapPin } from 'lucide-react';
import { BountyStatus, CampusConfig, CampusLocationNode } from '../../types';

interface CampusRouteMapProps {
  campus: CampusConfig;
  pickup: CampusLocationNode;
  handover: CampusLocationNode;
  status?: BountyStatus;
  compact?: boolean;
}

function getMarkerProgress(status?: BountyStatus): number {
  switch (status) {
    case 'open':
    case 'assigned':
      return 0.08;
    case 'heading_to_pickup':
      return 0.2;
    case 'collected':
      return 0.45;
    case 'out_for_handover':
      return 0.72;
    case 'delivered':
      return 1;
    default:
      return 0.25;
  }
}

export const CampusRouteMap: React.FC<CampusRouteMapProps> = ({
  campus,
  pickup,
  handover,
  status,
  compact = false,
}) => {
  const allNodes = [...campus.pickupPoints, ...campus.handoverLocations];
  const progress = getMarkerProgress(status);
  const mx = pickup.x + (handover.x - pickup.x) * progress;
  const my = pickup.y + (handover.y - pickup.y) * progress;

  // Curved path control point for clean campus walkway arc
  const cx = (pickup.x + handover.x) / 2;
  const cy = Math.min(pickup.y, handover.y) - 10;

  // Quadratic bezier point for live marker
  const t = progress;
  const bx = (1 - t) * (1 - t) * pickup.x + 2 * (1 - t) * t * cx + t * t * handover.x;
  const by = (1 - t) * (1 - t) * pickup.y + 2 * (1 - t) * t * cy + t * t * handover.y;

  const isValidMarker = Number.isFinite(bx) && Number.isFinite(by);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF4EA] text-[#FC8019]">
            <Navigation className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">
              {pickup.label} → {handover.label}
            </p>
            <p className="text-[11px] text-slate-500">{campus.shortName} Live Campus Route</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">
            <MapPin className="h-3 w-3 text-[#FC8019]" />
            {handover.distanceMeters}m
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4EA] px-2 py-0.5 text-[#C2410C]">
            <Clock className="h-3 w-3" />
            ~{handover.walkMins} min
          </span>
        </div>
      </div>

      <div className={`relative bg-[#F8FAFC] ${compact ? 'h-44' : 'h-56'}`}>
        <svg viewBox="0 0 100 95" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          {/* Subtle campus grid & lawn zones */}
          <defs>
            <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M 8 0 L 0 0 0 8"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.3"
              />
            </pattern>
          </defs>
          <rect width="100" height="95" fill="url(#grid)" />

          {/* Campus building footprints */}
          <rect x="31" y="18" width="14" height="12" rx="2" fill="#E8EEF5" stroke="#CBD5E1" strokeWidth="0.4" />
          <rect x="42" y="37" width="14" height="13" rx="2" fill="#E8EEF5" stroke="#CBD5E1" strokeWidth="0.4" />
          <rect x="45" y="61" width="14" height="12" rx="2" fill="#E8EEF5" stroke="#CBD5E1" strokeWidth="0.4" />
          <rect x="62" y="16" width="12" height="11" rx="2" fill="#FEF3C7" stroke="#FCD34D" strokeWidth="0.4" />
          <rect x="76" y="30" width="12" height="12" rx="2" fill="#FFEDD5" stroke="#FDBA74" strokeWidth="0.5" />
          <rect x="78" y="60" width="12" height="12" rx="2" fill="#FEF3C7" stroke="#FCD34D" strokeWidth="0.4" />

          {/* Main campus roads */}
          <path d="M 8 52 L 94 52" stroke="#FFFFFF" strokeWidth="3.5" />
          <path d="M 8 52 L 94 52" stroke="#CBD5E1" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
          <path d="M 38 14 L 38 86" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M 66 12 L 66 86" stroke="#FFFFFF" strokeWidth="2.5" />

          {/* Other campus reference nodes */}
          {allNodes
            .filter((n) => n.id !== pickup.id && n.id !== handover.id)
            .map((node) => (
              <g key={node.id}>
                <circle cx={node.x} cy={node.y} r="1.6" fill="#94A3B8" />
                <text
                  x={node.x}
                  y={node.y + 4.8}
                  textAnchor="middle"
                  fontSize="2.6"
                  fill="#64748B"
                  fontWeight="500"
                >
                  {node.shortLabel ?? node.label}
                </text>
              </g>
            ))}

          {/* Active route curve */}
          <path
            d={`M ${pickup.x} ${pickup.y} Q ${cx} ${cy} ${handover.x} ${handover.y}`}
            fill="none"
            stroke="#FC8019"
            strokeWidth="1.2"
            strokeDasharray="2.2 1.8"
            strokeLinecap="round"
          />

          {/* Pickup Node */}
          <g>
            <circle cx={pickup.x} cy={pickup.y} r="3.4" fill="#0F172A" />
            <circle cx={pickup.x} cy={pickup.y} r="1.4" fill="#FFFFFF" />
            <text
              x={pickup.x}
              y={pickup.y + 7}
              textAnchor="middle"
              fontSize="2.9"
              fill="#0F172A"
              fontWeight="700"
            >
              {pickup.shortLabel ?? 'Pickup'}
            </text>
          </g>

          {/* Handover Node */}
          <g>
            <circle cx={handover.x} cy={handover.y} r="4.8" fill="#FC8019" opacity="0.2" />
            <circle cx={handover.x} cy={handover.y} r="3.1" fill="#FC8019" />
            <circle cx={handover.x} cy={handover.y} r="1.2" fill="#FFFFFF" />
            <text
              x={handover.x}
              y={handover.y + 7}
              textAnchor="middle"
              fontSize="2.9"
              fill="#C2410C"
              fontWeight="700"
            >
              {handover.shortLabel ?? 'Drop'}
            </text>
          </g>

          {/* Live animated collector dot */}
          {status && (
            <g>
              <circle
                cx={isValidMarker ? bx : mx}
                cy={isValidMarker ? by : my}
                r="3.8"
                fill="#10B981"
                opacity="0.28"
              />
              <circle
                cx={isValidMarker ? bx : mx}
                cy={isValidMarker ? by : my}
                r="2.1"
                fill="#059669"
                stroke="#FFFFFF"
                strokeWidth="0.7"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
