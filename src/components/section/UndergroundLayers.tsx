import { useMemo, type Ref } from 'react';
import {
  AGGREGATE,
  BUILDING,
  FOUNDATION_BOTTOM,
  INLET_X,
  ROOTS,
  ROOTZONE,
  SEEPAGE,
  SEWER,
  SIDEWALK,
  SLOTS,
  STONES,
  SUBSTRATE,
  grains,
  substrateBottom,
  substrateTop,
  surfaceY,
  type Stone,
} from './geometry';
import { band, line } from './paths';

/*
 * The ground beneath the street, drawn once and shared by the street section and the before/after
 * comparison. `id` is the gradient prefix of the <StreetDefs> in the same <svg>.
 */

const spongeDeepTop = (x: number) => (x < SUBSTRATE.x0 ? FOUNDATION_BOTTOM : x > SUBSTRATE.x1 ? 196 : substrateBottom(x));

/** Deeper ground: darker, distinct, below the built layers. */
export function DeepGround({ id, top = spongeDeepTop, seepage = true }: { id: string; top?: (x: number) => number; seepage?: boolean }) {
  const deepGrains = useMemo(() => grains(9, 0, 1000, (x) => top(x) + 4, () => 380, 14), [top]);
  return (
    <g data-layer="deep">
      <path d={band(0, 1000, top, () => 440)} fill={`url(#${id}-deep)`} />
      {deepGrains.map((g, i) => (
        <circle key={i} cx={g.x} cy={g.y} r={0.5 + g.s * 0.8} fill={g.s > 0.55 ? '#241d17' : '#0f0c0a'} />
      ))}
      {/* soft boundary to the layers above (not a water table) */}
      <path d={line(0, 1000, top, 8)} fill="none" stroke="#5a4a3a" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="1 4" />
      {/* schematic, uncertain seepage */}
      {seepage && (
        <g className="seepage">
          {SEEPAGE.map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <path d="M0 0 V22" />
              <text x="5" y="20">?</text>
            </g>
          ))}
        </g>
      )}
      <path className="edge" d={band(0, 1000, top, () => 439)} />
    </g>
  );
}

/** Road foundation: compacted gravel aggregate. */
export function Foundation({ id, x1 = SUBSTRATE.x0, ground = surfaceY, stones = AGGREGATE }: {
  id: string;
  x1?: number;
  ground?: (x: number) => number;
  stones?: Stone[];
}) {
  return (
    <g data-layer="foundation">
      <path d={band(SIDEWALK.x0, x1, (x) => ground(x) + 6, () => FOUNDATION_BOTTOM)} fill={`url(#${id}-foundation)`} />
      {stones.map((s, i) => (
        <ellipse
          key={i}
          cx={s.x}
          cy={s.y}
          rx={s.rx}
          ry={s.ry}
          transform={`rotate(${s.rot.toFixed(0)} ${s.x.toFixed(1)} ${s.y.toFixed(1)})`}
          fill={s.shade > 0.7 ? '#5a554d' : s.shade > 0.4 ? '#48443e' : '#3c3833'}
        />
      ))}
      <rect x={BUILDING.x0} y="176" width={BUILDING.x1 - BUILDING.x0} height="58" fill="#161c27" />
      <path className="edge" d={band(SIDEWALK.x0, x1, (x) => ground(x) + 6, () => FOUNDATION_BOTTOM)} />
    </g>
  );
}

/** Existing drainage: inlet shaft, connection and sewer. */
export function Drainage() {
  return (
    <g className="infra">
      <rect x={INLET_X - 4} y="180" width="8" height="56" fill="#10151d" stroke="#46505f" strokeWidth="1" />
      <path d={`M${INLET_X} 236 Q${INLET_X - 40} 250 ${SEWER.x + SEWER.r} ${SEWER.y - 4}`} fill="none" stroke="#3a4352" strokeWidth="7" strokeLinecap="round" />
      <circle cx={SEWER.x} cy={SEWER.y} r={SEWER.r} fill="#121720" stroke="#46505f" strokeWidth="3" />
    </g>
  );
}

/** Tree substrate: stones, soil particles and open pores. */
export function Substrate({ id }: { id: string }) {
  const substrateGrains = useMemo(() => grains(13, SUBSTRATE.x0, SUBSTRATE.x1, (x) => substrateTop(x) + 1, (x) => substrateBottom(x) - 1, 5), []);
  return (
    <g data-layer="substrate">
      <path d={band(SUBSTRATE.x0, SUBSTRATE.x1, substrateTop, substrateBottom)} fill={`url(#${id}-substrate)`} />
      {substrateGrains.map((g, i) => (
        <circle key={`g${i}`} cx={g.x} cy={g.y} r={0.4 + g.s * 0.6} fill={g.s > 0.5 ? '#54453a' : '#241c15'} />
      ))}
      {STONES.map((s, i) => (
        <ellipse
          key={i}
          cx={s.x}
          cy={s.y}
          rx={s.rx}
          ry={s.ry}
          transform={`rotate(${s.rot.toFixed(0)} ${s.x.toFixed(1)} ${s.y.toFixed(1)})`}
          fill={s.shade > 0.75 ? '#6c5a47' : s.shade > 0.5 ? '#5b4b3b' : s.shade > 0.25 ? '#4c3f32' : '#41362b'}
        />
      ))}
      {/* pore spaces between the stones */}
      {SLOTS.map((s, i) => (
        <ellipse key={`p${i}`} cx={s.x} cy={s.y} rx="3" ry="2.4" fill="#171009" />
      ))}
      <path className="edge" d={band(SUBSTRATE.x0, SUBSTRATE.x1, substrateTop, substrateBottom)} />
    </g>
  );
}

/** Root zone: moisture and branching roots. */
export function RootZone({ id, moistureRef, rootsRef }: { id: string; moistureRef?: Ref<SVGEllipseElement>; rootsRef?: Ref<SVGGElement> }) {
  return (
    <g data-layer="rootzone">
      <ellipse ref={moistureRef} cx={ROOTZONE.cx} cy={ROOTZONE.cy} rx={ROOTZONE.rx} ry={ROOTZONE.ry} fill={`url(#${id}-moist)`} opacity="0" />
      <g ref={rootsRef} className="roots" fill="none" strokeLinecap="round">
        {ROOTS.map((r, i) => (
          <path key={i} d={r.d} strokeWidth={r.w} className={`root-l${r.level}`} />
        ))}
      </g>
      <ellipse className="edge" cx={ROOTZONE.cx} cy={ROOTZONE.cy} rx={ROOTZONE.rx} ry={ROOTZONE.ry} />
    </g>
  );
}
