import { BUILDING, INLET_X, PLANTED, ROOTS, SEWER, SIDEWALK, SLOTS, TREE, surfaceY } from '../section/geometry';
import { pointAlong } from '../section/paths';
import { FOLLOW, GONE_FROM, SpongeWater, pondDepth, rootWetness, type ComparisonSim, type Particle, type StreetKind } from './waterModel';

/** Water colours. The illustration is a night scene in both themes, so there is one palette. */
export const WATER = { runoff: '#22d3ee', soil: '#38bdf8', root: '#34d399', sewer: '#93a4ba', vapour: '#a7f3d0' };

const COLOR: Record<Particle['k'], string> = {
  pipe: WATER.runoff,
  runoff: WATER.runoff,
  collect: WATER.runoff,
  overflow: WATER.sewer,
  sewer: '#a5f3fc',
  infil: WATER.soil,
  deep: WATER.soil,
  uptake: WATER.root,
  sap: WATER.root,
  vapour: WATER.vapour,
};

const TAU = Math.PI * 2;
const BIN = 25;
const rootPaths: Path2D[] = [];
let glow: HTMLCanvasElement | null = null;
/** soft blue blob, drawn once and stamped for every wet pore */
function glowSprite() {
  if (glow) return glow;
  glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const c = glow.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(56,189,248,.55)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return glow;
}

function canopyTop(x: number) {
  let top = Infinity;
  for (const [cx, cy, r] of [[4, 74, 44], [-30, 92, 28], [38, 90, 30], [6, 52, 26]]) {
    const dx = x - TREE.x - cx;
    if (Math.abs(dx) < r) top = Math.min(top, cy - Math.sqrt(r * r - dx * dx));
  }
  return top;
}

/** Draw one street's water in drawing units (the context is already scaled; `scale` is CSS pixels per unit). */
export function drawWater(c: CanvasRenderingContext2D, sim: ComparisonSim, kind: StreetKind, scale: number) {
  const street = sim[kind];
  const sponge = street instanceof SpongeWater ? street : null;
  const ground = (x: number) => street.ground(x);
  const px = 1 / scale; // one CSS pixel
  const following = sim.follow >= 0;
  const dim = following ? 0.4 : 1;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  /* rain: the same drops in both streets */
  c.strokeStyle = '#7dd3fc';
  c.lineWidth = Math.max(1, 1.1 * px);
  c.globalAlpha = 0.55 * dim;
  c.beginPath();
  for (const d of sim.drops) {
    const stop = d.x > BUILDING.x0 - 6 && d.x < BUILDING.x1 + 6 ? BUILDING.roof - 6 : sponge ? canopyTop(d.x) : Infinity;
    if (d.y > stop) continue;
    c.moveTo(d.x + 1.4, d.y - 11);
    c.lineTo(d.x, d.y);
  }
  c.stroke();

  if (sponge) drawSoilWater(c, sponge, px, dim);

  /* standing water at the gutter */
  const depth = pondDepth(street.pond);
  if (depth > 0.2) {
    const level = surfaceY(INLET_X) - depth;
    fillTo(c, SIDEWALK.x0, sponge ? PLANTED.x0 : 1000, ground, level, dim);
  }

  /* runoff as one moving sheet: thicker where more water is on its way */
  const bins = new Float32Array(1000 / BIN + 2);
  for (const p of street.ps) if (p.k === 'runoff' || p.k === 'collect') bins[Math.max(0, Math.min(bins.length - 1, Math.floor(p.x / BIN)))]++;
  const smooth = (i: number) => {
    const k = Math.max(1, Math.min(bins.length - 2, i));
    return (bins[k - 1] + 2 * bins[k] + bins[k + 1]) / 4;
  };
  const flowAt = (x: number) => {
    const u = x / BIN - 0.5;
    const i = Math.floor(u);
    return smooth(i) * (1 - u + i) + smooth(i + 1) * (u - i);
  };
  // the sheet follows the street: to the gutter, and in the sponge-city street on into the depression
  const end = sponge ? PLANTED.x0 + 60 : 1000;
  const sheet = (alpha: number, base: number, gain: number, max: number) => {
    c.globalAlpha = alpha * dim;
    c.fillStyle = WATER.runoff;
    c.beginPath();
    c.moveTo(SIDEWALK.x0, ground(SIDEWALK.x0));
    for (let x = SIDEWALK.x0; x <= end; x += 5) {
      const n = flowAt(x);
      // thins out to nothing where no water is on its way
      c.lineTo(x, ground(x) - Math.min(max, base * Math.min(1, n * 2.5) + n * gain));
    }
    for (let x = end; x >= SIDEWALK.x0; x -= 5) c.lineTo(x, ground(x) + 0.3);
    c.fill();
  };
  sheet(0.22, 7, 1, 13);
  sheet(0.95, 3.6, 0.8, 8);
  /* direction: arrowheads that travel with the water */
  const arrows: [number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const s = (i * 105 + sim.time * 62) % 945;
    for (const dir of sponge ? [1] : [1, -1]) {
      const x = dir > 0 ? SIDEWALK.x0 + 10 + s : 990 - s;
      if ((dir > 0 ? x < INLET_X - 12 : x > INLET_X + 34) && flowAt(x) > 0.2) arrows.push([x, dir]);
    }
  }
  c.strokeStyle = '#ecfeff';
  c.lineWidth = Math.max(1.7 * px, 2);
  c.globalAlpha = dim;
  c.beginPath();
  for (const [x, dir] of arrows) {
    const y = ground(x) - 3;
    c.moveTo(x - 8 * dir, y - 6);
    c.lineTo(x, y);
    c.lineTo(x - 8 * dir, y + 6);
  }
  c.stroke();

  /* drain, connection and sewer */
  if (street.sewer > 0.02) {
    c.strokeStyle = WATER.runoff;
    c.globalAlpha = Math.min(0.95, 0.15 + street.sewer * 1.3) * dim;
    c.lineWidth = 1 + street.sewer * 5;
    c.beginPath();
    c.moveTo(INLET_X, 182);
    c.lineTo(INLET_X, 234);
    c.quadraticCurveTo(INLET_X - 40, 250, SEWER.x + SEWER.r, SEWER.y - 4);
    c.stroke();
    c.save();
    c.beginPath();
    c.arc(SEWER.x, SEWER.y, SEWER.r - 2, 0, TAU);
    c.clip();
    c.globalAlpha = 0.7 * dim;
    c.fillStyle = WATER.sewer;
    const top = SEWER.y + SEWER.r - 2 - Math.min(0.92, 0.12 + street.sewer * 0.8) * (2 * SEWER.r - 4);
    c.beginPath();
    c.moveTo(SEWER.x - 20, SEWER.y + 20);
    for (let x = -20; x <= 20; x += 4) c.lineTo(SEWER.x + x, top + Math.sin(x * 0.35 + sim.time * 4) * 0.9);
    c.lineTo(SEWER.x + 20, SEWER.y + 20);
    c.fill();
    c.restore();
  }

  /* particles */
  const r = Math.max(2.2, 1.7 * px);
  for (const p of street.ps) {
    const up = p.k === 'vapour';
    c.globalAlpha = (up ? 0.75 : 0.92) * p.fade * dim;
    if (up || p.k === 'deep') {
      // slower, less certain processes are drawn hollow
      c.strokeStyle = COLOR[p.k];
      c.lineWidth = Math.max(1, px);
      c.beginPath();
      c.arc(p.x, p.y, up ? r * 1.15 : r * 0.9, 0, TAU);
      c.stroke();
    } else {
      c.fillStyle = COLOR[p.k];
      c.beginPath();
      c.arc(p.x, p.y, r, 0, TAU);
      c.fill();
    }
  }

  if (following) drawFollowed(c, sim, kind, px);
  c.globalAlpha = 1;
}

/** Fill between the ground and a water level. */
function fillTo(c: CanvasRenderingContext2D, x0: number, x1: number, ground: (x: number) => number, level: number, dim: number) {
  c.beginPath();
  c.moveTo(x0, Math.max(level, ground(x0)));
  for (let x = x0; x <= x1; x += 4) c.lineTo(x, Math.min(level, ground(x)));
  for (let x = x1; x >= x0; x -= 4) c.lineTo(x, ground(x));
  c.closePath();
  c.fillStyle = WATER.runoff;
  c.globalAlpha = 0.6 * dim;
  c.fill();
}

function drawSoilWater(c: CanvasRenderingContext2D, s: SpongeWater, px: number, dim: number) {
  const sprite = glowSprite();
  for (let i = 0; i < SLOTS.length; i++) {
    const wet = Math.max(0, s.fill[i] - 0.1);
    if (wet < 0.02) continue;
    c.globalAlpha = Math.min(0.6, wet * 0.75) * dim;
    c.drawImage(sprite, SLOTS[i].x - 19, SLOTS[i].y - 16, 38, 32);
  }
  /* roots that can reach water */
  if (!rootPaths.length) for (const root of ROOTS) rootPaths.push(new Path2D(root.d));
  c.strokeStyle = WATER.root;
  for (let i = 0; i < ROOTS.length; i++) {
    const w = rootWetness(s.fill, i);
    if (w < 0.03) continue;
    c.globalAlpha = w * 0.85 * dim;
    c.lineWidth = Math.max(ROOTS[i].w * 0.8, px);
    c.stroke(rootPaths[i]);
  }
  /* pores holding water */
  c.fillStyle = WATER.soil;
  const big = Math.max(1, 0.75 * px);
  for (let i = 0; i < SLOTS.length; i++) {
    const f = s.fill[i];
    c.globalAlpha = Math.min(1, 0.1 + f * 1.1) * dim;
    c.beginPath();
    c.arc(SLOTS[i].x, SLOTS[i].y, (1 + f * 2.1) * big, 0, TAU);
    c.fill();
  }
  /* damp topsoil, then water standing in the depression */
  const damp = Math.min(0.4, s.stored * 0.6);
  c.globalAlpha = damp * dim;
  c.beginPath();
  for (let x = PLANTED.x0; x <= PLANTED.x1; x += 4) c.lineTo(x, surfaceY(x));
  for (let x = PLANTED.x1; x >= PLANTED.x0; x -= 4) c.lineTo(x, surfaceY(x) + 22);
  c.fill();
  if (s.bowl > 1) fillTo(c, PLANTED.x0, PLANTED.x1, surfaceY, 194 - 17 * Math.sqrt(s.bowlLevel), dim);
}

function drawFollowed(c: CanvasRenderingContext2D, sim: ComparisonSim, kind: StreetKind, px: number) {
  const step = FOLLOW[sim.follow];
  const t = Math.min(1, sim.followT / step.ms);
  const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const [x, y] = pointAlong(step.path[kind], ease);

  /* where it has been */
  c.globalAlpha = 0.8;
  c.strokeStyle = '#cffafe';
  c.lineWidth = Math.max(1.3, px);
  c.setLineDash([2, 5]);
  c.beginPath();
  for (let i = 0; i < sim.follow; i++) for (const q of FOLLOW[i].path[kind]) c.lineTo(q[0], q[1]);
  for (let u = 0; u <= 1; u += 0.1) c.lineTo(...pointAlong(step.path[kind], u * ease));
  c.stroke();
  c.setLineDash([]);

  // in the conventional street the drop leaves with the sewer and is not seen again
  const gone = kind === 'before' && sim.follow >= GONE_FROM;
  const alpha = gone ? (sim.follow === GONE_FROM ? 1 - t : 0) : sim.follow === FOLLOW.length - 1 ? 1 - Math.max(0, t - 0.6) * 2.5 : 1;
  if (alpha <= 0) return;
  const size = Math.max(5, 4.4 * px);
  c.globalAlpha = 0.28 * alpha;
  c.fillStyle = '#67e8f9';
  c.beginPath();
  c.arc(x, y, size * 2.5, 0, TAU);
  c.fill();
  c.globalAlpha = alpha;
  c.fillStyle = '#ecfeff';
  c.strokeStyle = kind === 'after' && sim.follow >= 4 ? WATER.root : WATER.runoff;
  c.lineWidth = Math.max(2, 1.6 * px);
  c.beginPath();
  c.arc(x, y, size, 0, TAU);
  c.fill();
  c.stroke();
}
