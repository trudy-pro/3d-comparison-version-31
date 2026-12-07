import { useMemo, type ReactNode, type Ref } from 'react';
import { BUILDING, DOWNPIPE_X, INLET_X, PAVERS, PLANTED, SIDEWALK, STREET, TREE, grains, surfaceY } from './geometry';
import { band, line } from './paths';

/*
 * Street surface and everything above it, drawn once and shared by the street section and the
 * before/after comparison. `id` prefixes the gradients so several drawings can live on one page.
 */

export function StreetDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0b1424" />
        <stop offset="1" stopColor="#13213a" />
      </linearGradient>
      <linearGradient id={`${id}-deep`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#15110e" />
        <stop offset="1" stopColor="#090706" />
      </linearGradient>
      <linearGradient id={`${id}-substrate`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3a2e23" />
        <stop offset="1" stopColor="#2e251c" />
      </linearGradient>
      <linearGradient id={`${id}-topsoil`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3b2d20" />
        <stop offset="1" stopColor="#2f2419" />
      </linearGradient>
      <linearGradient id={`${id}-foundation`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#34322e" />
        <stop offset="1" stopColor="#2a2724" />
      </linearGradient>
      <radialGradient id={`${id}-moist`}>
        <stop offset="0" stopColor="#4fb6ff" stopOpacity="0.5" />
        <stop offset="0.6" stopColor="#4fb6ff" stopOpacity="0.18" />
        <stop offset="1" stopColor="#4fb6ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-entry`}>
        <stop offset="0" stopColor="#7fe9ff" stopOpacity="0.75" />
        <stop offset="1" stopColor="#7fe9ff" stopOpacity="0" />
      </radialGradient>
      <pattern id={`${id}-asphalt`} width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="#3a404b" />
        <circle cx="1.5" cy="2" r="0.6" fill="#4a515e" />
        <circle cx="4.5" cy="4.5" r="0.5" fill="#2f343d" />
      </pattern>
      <pattern id={`${id}-slabs`} width="24" height="6" patternUnits="userSpaceOnUse">
        <rect width="24" height="6" fill="#262b33" />
        <rect x="0.8" y="0" width="22.4" height="6" fill="#4a5466" />
      </pattern>
      <pattern id={`${id}-pavers`} width="18" height="7" patternUnits="userSpaceOnUse">
        <rect width="18" height="7" fill="#2a4a39" />
        <rect x="1.2" y="0.5" width="15.6" height="6" fill="#4d5a70" />
      </pattern>
      <marker id={`${id}-arr`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="#8fb8e6" />
      </marker>
    </defs>
  );
}

/** Planted infiltration depression. */
export function PlantedDepression({ id, wetRef }: { id: string; wetRef?: Ref<SVGPathElement> }) {
  const topsoilGrains = useMemo(() => grains(5, PLANTED.x0, PLANTED.x1, (x) => surfaceY(x) + 2, (x) => surfaceY(x) + 20, 7), []);
  return (
    <g data-layer="planted">
      <path d={band(PLANTED.x0, PLANTED.x1, (x) => surfaceY(x), (x) => surfaceY(x) + 22, 4)} fill={`url(#${id}-topsoil)`} />
      {topsoilGrains.map((g, i) => (
        <circle key={i} cx={g.x} cy={g.y} r={0.5 + g.s * 0.8} fill={g.s > 0.6 ? '#5a4634' : '#271d14'} />
      ))}
      <path ref={wetRef} d={band(PLANTED.x0, PLANTED.x1, (x) => surfaceY(x), (x) => surfaceY(x) + 22, 4)} fill="#2f6aa8" opacity="0" />
      {/* mulch / top of the planted soil */}
      <path d={line(PLANTED.x0 + 2, PLANTED.x1 - 2, (x) => surfaceY(x) + 1, 4)} fill="none" stroke="#5b4630" strokeWidth="2.4" />
      <path d={line(PLANTED.x0 + 4, PLANTED.x1 - 4, (x) => surfaceY(x) - 0.5)} fill="none" stroke="#2f6d4e" strokeWidth="1.6" />
      {/* low planting: grasses and a few perennial clumps */}
      {Array.from({ length: 16 }).map((_, i) => {
        const x = PLANTED.x0 + 12 + i * 11.2;
        if (Math.abs(x - TREE.x) < 12) return null;
        const y = surfaceY(x);
        return <path key={i} d={`M${x} ${y} q-3 -5 -4 -9 M${x} ${y} q0 -6 1 -11 M${x} ${y} q3 -4 5 -8`} stroke="#4c9b70" strokeWidth="1.1" fill="none" />;
      })}
      {[650, 768].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={surfaceY(x) - 6} rx="10" ry="7" fill="#2a6b4b" />
          <ellipse cx={x + 6} cy={surfaceY(x) - 9} rx="6" ry="5" fill="#33805a" />
        </g>
      ))}
      <path className="edge" d={band(PLANTED.x0, PLANTED.x1, (x) => surfaceY(x), (x) => surfaceY(x) + 22, 4)} />
    </g>
  );
}

/** Sealed sidewalk and asphalt, identical in both streets; `children` is whatever lies beyond the gutter. */
export function StreetSurface({ id, children }: { id: string; children: ReactNode }) {
  return (
    <g data-layer="surface">
      {/* sidewalk slabs */}
      <rect x={SIDEWALK.x0} y="170" width={SIDEWALK.x1 - SIDEWALK.x0} height="6" fill={`url(#${id}-slabs)`} />
      <rect x={SIDEWALK.x0} y="176" width={SIDEWALK.x1 - SIDEWALK.x0} height="3" fill="#2a2e35" />
      {/* curb between sidewalk and street */}
      <rect x={SIDEWALK.x1 - 3} y="167" width="7" height="16" rx="1" fill="#6b7489" />
      {/* asphalt, falling gently toward the planted strip, with a thin binder course below */}
      <path d={band(STREET.x0, STREET.x1, (x) => surfaceY(x), (x) => surfaceY(x) + 7)} fill={`url(#${id}-asphalt)`} />
      <path d={line(STREET.x0, STREET.x1, (x) => surfaceY(x) + 0.4)} fill="none" stroke="#7d889c" strokeWidth="0.9" strokeOpacity="0.8" />
      <path d={band(STREET.x0, STREET.x1, (x) => surfaceY(x) + 7, (x) => surfaceY(x) + 9)} fill="#22252b" />
      {/* street inlet grate */}
      <rect x={INLET_X - 7} y={surfaceY(INLET_X) - 0.5} width="14" height="3" fill="#8794ab" />
      {children}
    </g>
  );
}

/** Beyond the gutter in the sponge-city street: curb opening and permeable parking paving. */
export function SpongeEdge({ id }: { id: string }) {
  return (
    <>
      {/* low curb with an opening: runoff enters the planted area here */}
      <rect x={STREET.x1 - 6} y={surfaceY(STREET.x1 - 6) + 3} width="8" height="12" rx="1" fill="#6b7489" />
      <circle className="entry-glow" cx={STREET.x1 + 2} cy={surfaceY(STREET.x1) + 1} r="11" fill={`url(#${id}-entry)`} />
      <path className="entry-mark" d={`M${STREET.x1 - 10} ${surfaceY(STREET.x1) - 7} q8 -1 12 6`} />
      {/* permeable parking paving (open joints) + bedding */}
      <rect x={PAVERS.x0} y="176" width={PAVERS.x1 - PAVERS.x0} height="7" fill={`url(#${id}-pavers)`} />
      <rect x={PAVERS.x0} y="183" width={PAVERS.x1 - PAVERS.x0} height="11" fill="#3a332b" />
      <rect x={PAVERS.x0 - 3} y="172" width="6" height="12" rx="1" fill="#6b7489" />
      <path className="edge" d={`${band(SIDEWALK.x0, STREET.x1, (x) => surfaceY(x), (x) => surfaceY(x) + 7)} M${PAVERS.x0} 176 H${PAVERS.x1} V194 H${PAVERS.x0} Z`} />
    </>
  );
}

/** Sky, building and, where there is one, the street tree. */
export function AboveGround({ id, dim, tree = true }: { id: string; dim: boolean; tree?: boolean }) {
  return (
    <g className={`layer-above ${dim ? 'dim' : ''}`}>
      <rect x="0" y="0" width="1000" height="168" fill={`url(#${id}-sky)`} />
      <path d={`M0 168 H${SIDEWALK.x0} V176 H0 Z`} fill={`url(#${id}-sky)`} />
      <rect x={BUILDING.x0} y={BUILDING.roof} width={BUILDING.x1 - BUILDING.x0} height={176 - BUILDING.roof} fill="#1a2538" />
      <rect x={BUILDING.x0 - 6} y={BUILDING.roof - 6} width={BUILDING.x1 - BUILDING.x0 + 12} height="7" fill="#253552" />
      {Array.from({ length: 4 }).map((_, r) =>
        Array.from({ length: 3 }).map((__, c) => <rect key={`${r}-${c}`} x={38 + c * 44} y={54 + r * 28} width="22" height="15" fill="#22324d" />),
      )}
      <path d={`M${BUILDING.x1 + 2} ${BUILDING.roof + 2} H${DOWNPIPE_X} V168`} fill="none" stroke="#4a5a76" strokeWidth="4" />
      {tree && (
        <>
          <rect x={TREE.x - 4} y="86" width="9" height={TREE.base - 86} fill="#3c2c22" />
          <g className="canopy">
            <circle cx={TREE.x + 4} cy="74" r="44" fill="#1d5a40" />
            <circle cx={TREE.x - 30} cy="92" r="28" fill="#21664a" />
            <circle cx={TREE.x + 38} cy="90" r="30" fill="#1b5139" />
            <circle cx={TREE.x + 6} cy="52" r="26" fill="#247353" />
          </g>
        </>
      )}
    </g>
  );
}
