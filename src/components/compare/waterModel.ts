import type { RainLevel } from '../../rain';
import {
  BUILDING,
  DOWNPIPE_X,
  INLET_X,
  JOURNEY_STEPS,
  PLANTED,
  ROOT_NODES,
  ROOTS,
  SEWER,
  SIDEWALK,
  SLOTS,
  STREET,
  TREE,
  rng,
  substrateBottom,
  substrateTop,
  surfaceY,
} from '../section/geometry';

/**
 * Conceptual water model behind the before/after comparison. One clock and one stream of raindrops
 * drive both streets, so every difference on screen comes from the street and not from the rain.
 * Rates and capacities are chosen to make the processes readable. They are not measurements.
 */

export type StreetKind = 'before' | 'after';
export type Phase = 'dry' | 'rain' | 'draining' | 'later';

type Kind = 'pipe' | 'runoff' | 'overflow' | 'collect' | 'sewer' | 'infil' | 'deep' | 'uptake' | 'sap' | 'vapour';
export interface Particle {
  k: Kind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  v: number;
  age: number;
  seed: number;
  fade: number;
  slot: number;
}

/** A falling drop. Only `load` drops carry water into the model; the others just show the rain. */
export interface Raindrop { x: number; y: number; load: boolean }

const DROPS_PER_SECOND = [7, 17, 40];
const VISIBLE_PER_LOAD = 4;
const FALL_SPEED = 430;
/** packets per second the street drain can take, the same drain in both streets */
const DRAIN_RATE = 24;
const POND_MAX = 240;

/** The same street without the planted strip: sealed pavement on both sides of the gutter. */
export function conventionalY(x: number): number {
  return x < STREET.x1 ? surfaceY(x) : 170;
}

/** Depth of standing water at the gutter, in drawing units. */
export const pondDepth = (pond: number) => (pond < 5 ? 0 : 15 * Math.sqrt(Math.min(1, (pond - 5) / (POND_MAX - 5))));

abstract class Street {
  ps: Particle[] = [];
  /** water waiting at the gutter because the drain is busy */
  pond = 0;
  /** 0..1 share of the drain capacity in use, smoothed */
  sewer = 0;
  private drainBudget = 0;
  protected rand: () => number;

  constructor(seed: number) {
    this.rand = rng(seed);
  }

  abstract land(x: number): void;
  abstract ground(x: number): number;
  protected abstract move(p: Particle, dt: number): boolean;
  /** fraction of this street's surface water still on the move */
  get surfaceWater() {
    let n = this.pond;
    for (const p of this.ps) if (p.k === 'runoff' || p.k === 'pipe' || p.k === 'collect' || p.k === 'overflow') n++;
    return n;
  }

  protected add(p: Partial<Particle> & Pick<Particle, 'k' | 'x' | 'y'>) {
    if (this.ps.length < 420) this.ps.push({ tx: 0, ty: 0, v: 0, age: 0, seed: this.rand(), fade: 1, slot: -1, ...p });
  }

  protected downpipe() {
    this.add({ k: 'pipe', x: DOWNPIPE_X, y: BUILDING.roof + 6, ty: 168, v: 150 });
  }

  step(dt: number, _raining: boolean) {
    this.ps = this.ps.filter((p) => {
      p.age += dt;
      return this.common(p, dt) ?? this.move(p, dt);
    });
    this.drainBudget = Math.min(1.5, this.drainBudget + DRAIN_RATE * dt);
    let drained = 0;
    while (this.pond >= 1 && this.drainBudget >= 1) {
      this.pond--;
      this.drainBudget--;
      drained++;
      this.add({ k: 'sewer', x: INLET_X + (this.rand() - 0.5) * 3, y: 181, v: 85 });
    }
    this.sewer += (drained / (DRAIN_RATE * dt) - this.sewer) * Math.min(1, dt * 1.2);
  }

  /** movement that is identical in both streets */
  private common(p: Particle, dt: number): boolean | undefined {
    switch (p.k) {
      case 'pipe':
        p.y += p.v * dt;
        if (p.y >= p.ty) {
          p.k = 'runoff';
          p.x = DOWNPIPE_X + 3;
          p.v = 105;
        }
        return true;
      case 'sewer': {
        // down the inlet shaft, along the connection and into the sewer
        if (p.y < 236) {
          p.y += p.v * dt;
          return true;
        }
        const tx = SEWER.x + SEWER.r * 0.4;
        const dx = tx - p.x;
        const dy = SEWER.y + 2 - p.y;
        const d = Math.hypot(dx, dy);
        p.x += (dx / d) * p.v * dt;
        p.y += (dy / d) * p.v * dt;
        return d > 4;
      }
      default:
        return undefined;
    }
  }
}

/* ------------------------------------------------------------------ before: sealed street */

export class ConventionalWater extends Street {
  ground(x: number) {
    return conventionalY(x);
  }
  land(x: number) {
    if (x < BUILDING.x0) return;
    if (x < BUILDING.x1) this.downpipe();
    // joints and cracks let in very little
    else if (this.rand() < 0.03) this.add({ k: 'infil', x, y: this.ground(x) + 8, v: 7 });
    else this.add({ k: 'runoff', x, y: this.ground(x) - 1.5, v: 95 + this.rand() * 30 });
  }
  protected move(p: Particle, dt: number) {
    if (p.k === 'infil') {
      p.y += p.v * dt;
      p.fade -= dt * 0.3;
      return p.fade > 0;
    }
    // everything else runs along the surface to the drain, from both sides
    const dir = p.x < INLET_X ? 1 : -1;
    p.x += dir * p.v * dt;
    p.y = this.ground(p.x) - 1.5;
    if ((INLET_X - p.x) * dir > 0) return true;
    this.pond = Math.min(POND_MAX, this.pond + 1);
    return false;
  }
}

/* ------------------------------------------------------------------ after: sponge-city street */

/** moisture one packet of water adds to a pore */
const PACKET = 0.1;
/** above this, pores drain downward by gravity; below it, water stays put until roots use it */
export const HELD = 0.36;
const BOWL_MAX = 70;
const BOWL_INFILTRATION = 22;

/** neighbouring pores, with the vertical share of each link */
const LINKS: { a: number; b: number; down: number }[] = (() => {
  const out: { a: number; b: number; down: number }[] = [];
  for (let a = 0; a < SLOTS.length; a++) {
    for (let b = a + 1; b < SLOTS.length; b++) {
      const d = Math.hypot(SLOTS[a].x - SLOTS[b].x, SLOTS[a].y - SLOTS[b].y);
      if (d < 23) out.push({ a, b, down: (SLOTS[b].y - SLOTS[a].y) / d });
    }
  }
  return out;
})();
const ENTRY = SLOTS.flatMap((s, i) => (s.y - substrateTop(s.x) < 20 ? [i] : []));
const BOTTOM = SLOTS.flatMap((s, i) => (substrateBottom(s.x) - s.y < 18 ? [i] : []));
const ROOTED = SLOTS.flatMap((s, i) => (s.root ? [i] : []));
const NEAREST_ROOT = SLOTS.map((s) =>
  ROOT_NODES.reduce((best, n) => (Math.hypot(n[0] - s.x, n[1] - s.y) < Math.hypot(best[0] - s.x, best[1] - s.y) ? n : best), ROOT_NODES[0]),
);

export class SpongeWater extends Street {
  /** soil is rarely bone dry: a few pores start damp */
  static readonly START: number[] = SLOTS.map((_, i) => ((i * 7919) % 10 < 3 ? 0.12 : 0.04));
  fill = SpongeWater.START.slice();
  /** water standing in the planted depression */
  bowl = 0;
  overflowing = 0;
  private soak = 0;
  private deep = 0;
  private thirst = 0;
  private damp = 0;

  ground(x: number) {
    return surfaceY(x);
  }
  get bowlLevel() {
    return Math.min(1, this.bowl / BOWL_MAX);
  }
  get stored() {
    return this.fill.reduce((a, b) => a + b, 0) / this.fill.length;
  }

  land(x: number) {
    if (x < BUILDING.x0) return;
    if (x < BUILDING.x1) this.downpipe();
    else if (x < STREET.x1) this.add({ k: 'runoff', x, y: surfaceY(x) - 1.5, v: 95 + this.rand() * 30 });
    else if (x < PLANTED.x1) this.bowl++;
    else if (!this.infiltrate(x, 176)) this.add({ k: 'collect', x, y: 174, tx: PLANTED.x1 - 30 - this.rand() * 50, v: -60 });
  }

  /** start a drop into a free pore near x; false when the soil there is full */
  private infiltrate(x: number, y: number) {
    let best = -1;
    let bestD = 60;
    for (const i of ENTRY) {
      if (this.fill[i] > 0.9) continue;
      const d = Math.abs(SLOTS[i].x - x) + this.rand() * 26;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) return false;
    this.add({ k: 'infil', x, y, tx: SLOTS[best].x, ty: SLOTS[best].y, slot: best, v: 17 + this.rand() * 9 });
    return true;
  }

  step(dt: number, raining: boolean) {
    super.step(dt, raining);

    // depression: soaks in as fast as the soil accepts it, spills to the drain when full
    this.soak = Math.min(2, this.soak + BOWL_INFILTRATION * dt);
    while (this.bowl >= 1 && this.soak >= 1) {
      this.soak--;
      const x = PLANTED.x0 + 22 + this.rand() * (PLANTED.x1 - PLANTED.x0 - 44);
      if (this.infiltrate(x, surfaceY(x))) this.bowl--;
    }
    let spilled = 0;
    while (this.bowl > BOWL_MAX) {
      this.bowl--;
      spilled++;
      this.add({ k: 'overflow', x: PLANTED.x0 + 6, y: 176, v: 34 });
    }
    this.overflowing += ((spilled > 0 ? 1 : 0) - this.overflowing) * Math.min(1, dt * 1.5);

    // moisture spreads gradually between neighbouring pores, sideways by wetness and down by gravity
    const f = this.fill;
    for (const { a, b, down } of LINKS) {
      const upper = down >= 0 ? f[a] : f[b];
      const drive = 0.22 * (f[a] - f[b]) + 1.1 * down * Math.max(0, upper - HELD);
      if (Math.abs(drive) < 0.002) continue;
      const [from, to] = drive > 0 ? [a, b] : [b, a];
      const q = Math.min(Math.abs(drive) * dt, f[from] * 0.15, (1 - f[to]) * 0.15);
      f[from] -= q;
      f[to] += q;
    }
    // where conditions permit, the wettest pores at the bottom let some water go deeper
    for (const i of BOTTOM) {
      const q = Math.max(0, f[i] - HELD) * 0.06 * dt;
      f[i] -= q;
      this.deep += q;
      if (this.deep > PACKET) {
        this.deep -= PACKET;
        this.add({ k: 'deep', x: SLOTS[i].x, y: SLOTS[i].y, v: 8 + this.rand() * 5 });
      }
    }
    // roots: slow, and mostly visible once the rain has passed
    const uptake = raining ? 0.003 : 0.009;
    for (const i of ROOTED) {
      const q = Math.max(0, f[i] - 0.1) * uptake * dt;
      f[i] -= q;
      this.thirst += q;
    }
    if (this.thirst > PACKET / 3) {
      this.thirst -= PACKET / 3;
      const i = ROOTED[Math.floor(this.rand() * ROOTED.length)];
      if (f[i] > 0.15) {
        const [tx, ty] = NEAREST_ROOT[i];
        this.add({ k: 'uptake', x: SLOTS[i].x, y: SLOTS[i].y, tx, ty, v: 15 });
      }
    }
    // evaporation from the damp planted surface after the rain
    if (!raining) {
      this.damp += dt * 1.6 * Math.max(0, this.stored - 0.12);
      if (this.damp > 1) {
        this.damp--;
        const x = PLANTED.x0 + 20 + this.rand() * 150;
        this.add({ k: 'vapour', x, y: surfaceY(x) - 6, v: 13 });
      }
    }
  }

  protected move(p: Particle, dt: number) {
    switch (p.k) {
      case 'runoff':
        p.x += p.v * dt;
        p.y = surfaceY(p.x) - 1.5;
        if (p.x >= INLET_X && p.slot === -1) {
          p.slot = -2;
          // some runoff still reaches the existing drain directly
          if (this.rand() < 0.12) {
            this.pond = Math.min(POND_MAX, this.pond + 1);
            return false;
          }
        }
        if (p.x >= PLANTED.x0) {
          p.k = 'collect';
          p.tx = PLANTED.x0 + 30 + this.rand() * 80;
          p.v = 58;
        }
        return true;
      case 'collect':
        p.x += p.v * dt;
        p.y = surfaceY(p.x) - 1.2;
        if ((p.tx - p.x) * p.v > 0) return true;
        this.bowl++;
        return false;
      case 'overflow':
        p.x -= p.v * dt;
        p.y = 176;
        if (p.x > INLET_X) return true;
        this.pond = Math.min(POND_MAX, this.pond + 1);
        return false;
      case 'infil':
        // slow, weaving descent through connected pore spaces
        p.y += p.v * dt;
        p.x += (p.tx - p.x) * Math.min(1, dt * 0.9) + Math.sin(p.age * 3 + p.seed * 6.28) * 6 * dt;
        if (p.y < p.ty) return true;
        this.fill[p.slot] = Math.min(1, this.fill[p.slot] + PACKET);
        return false;
      case 'deep':
        p.y += p.v * dt;
        if (p.y > substrateBottom(p.x)) p.fade -= dt * 0.3;
        return p.fade > 0;
      case 'uptake': {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy);
        p.x += (dx / Math.max(d, 0.1)) * Math.min(d, p.v * dt);
        p.y += (dy / Math.max(d, 0.1)) * Math.min(d, p.v * dt);
        if (d > 1.5) return true;
        // reached a root: travel to the trunk, then up into the crown
        if (p.ty > TREE.base) {
          p.tx = TREE.x;
          p.ty = TREE.base;
          p.v = 38;
        } else {
          p.k = 'sap';
          p.ty = 60 + p.seed * 40;
        }
        return true;
      }
      case 'sap':
        p.y -= 42 * dt;
        p.x = TREE.x + Math.sin(p.age * 2 + p.seed * 6) * 1.2;
        if (p.y > p.ty) return true;
        p.k = 'vapour';
        p.x = TREE.x + (p.seed - 0.5) * 84;
        p.y = 62 - 30 * Math.sqrt(Math.max(0, 1 - ((p.x - TREE.x - 4) / 46) ** 2));
        p.v = 9;
        p.fade = 1;
        return true;
      case 'vapour':
        p.y -= p.v * dt;
        p.x += Math.sin(p.age * 1.6 + p.seed * 6.28) * 7 * dt;
        p.fade -= dt * 0.24;
        return p.fade > 0 && p.y > 3;
      default:
        return false;
    }
  }
}

/* ------------------------------------------------------------------ follow one drop, in both streets */

type Path = [number, number][];
const surfacePath = (x0: number, x1: number, f: (x: number) => number): Path =>
  Array.from({ length: 13 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 12;
    return [x, f(x) - 1.5];
  });

export interface FollowStep { ms: number; before: string; after: string; path: Record<StreetKind, Path> }

const START_X = 445;
/** the pore the followed drop settles in, and the root beside it */
const REST = SLOTS.reduce((best, s) => (Math.hypot(s.x - 724, s.y - 256) < Math.hypot(best.x - 724, best.y - 256) ? s : best), SLOTS[0]);
const REST_ROOT = NEAREST_ROOT[SLOTS.indexOf(REST)];
const inSewer: [number, number] = [SEWER.x + 2, SEWER.y + 4];

/* the sponge-city street uses the wording of the street section's own journey */
export const FOLLOW: FollowStep[] = [
  {
    ms: 2200,
    before: 'A drop lands on sealed asphalt.',
    after: 'The same drop lands on the same asphalt.',
    path: { before: [[START_X, 40], [START_X, surfaceY(START_X) - 1.5]], after: [[START_X, 40], [START_X, surfaceY(START_X) - 1.5]] },
  },
  {
    ms: 3600,
    before: 'It cannot soak in, so it runs to the drain.',
    after: JOURNEY_STEPS[2].text,
    path: { before: surfacePath(START_X, INLET_X, conventionalY), after: surfacePath(START_X, PLANTED.low - 8, surfaceY) },
  },
  {
    ms: 4200,
    before: 'It falls into the drain and reaches the sewer.',
    after: JOURNEY_STEPS[3].text,
    path: {
      before: [[INLET_X, 177], [INLET_X, 236], [546, 250], [SEWER.x + SEWER.r, SEWER.y - 4], inSewer],
      after: [[PLANTED.low - 8, surfaceY(PLANTED.low - 8)], [PLANTED.low - 4, 212], [PLANTED.low + 5, 232], [REST.x, REST.y]],
    },
  },
  {
    ms: 3600,
    before: 'The sewer carries it away from the street.',
    after: JOURNEY_STEPS[4].text,
    path: { before: [inSewer, inSewer], after: [[REST.x, REST.y], [REST.x, REST.y]] },
  },
  {
    ms: 4600,
    before: 'The ground below the street stays relatively dry.',
    after: JOURNEY_STEPS[5].text,
    path: { before: [inSewer, inSewer], after: [[REST.x, REST.y], REST_ROOT, [TREE.x, TREE.base + 4], [TREE.x, 100]] },
  },
  {
    ms: 3800,
    before: 'None of this drop is left for plants or cooling.',
    after: 'Later, some of it returns to the air through the leaves.',
    path: { before: [inSewer, inSewer], after: [[TREE.x, 100], [TREE.x + 8, 52], [TREE.x + 14, 24], [TREE.x + 8, 8]] },
  },
];
/** steps from here on no longer have a drop to show in the conventional street */
export const GONE_FROM = 3;

/* ------------------------------------------------------------------ shared simulation */

/** shortest time the moment just after the rain stays on screen, in seconds */
export const JUST_AFTER = 8;

export class ComparisonSim {
  before = new ConventionalWater(11);
  after = new SpongeWater(12);
  drops: Raindrop[] = [];
  raining = false;
  level: RainLevel = 1;
  /** seconds of simulated time, and since the rain stopped */
  time = 0;
  sinceRain = 0;
  follow = -1;
  followT = 0;
  private everRained = false;
  private acc = 0;
  /** drops per second now: glides to the chosen level within about a second */
  private rate = DROPS_PER_SECOND[1];
  private rand = rng(5);

  reset() {
    Object.assign(this, { before: new ConventionalWater(11), after: new SpongeWater(12), drops: [], time: 0, sinceRain: 0, acc: 0, everRained: false, follow: -1, followT: 0 });
    this.rand = rng(5);
  }

  get phase(): Phase {
    if (this.raining) return 'rain';
    if (!this.everRained) return 'dry';
    return this.sinceRain < JUST_AFTER || this.before.surfaceWater > 3 ? 'draining' : 'later';
  }

  step(dt: number) {
    this.time += dt;
    this.rate += (DROPS_PER_SECOND[this.level] - this.rate) * Math.min(1, dt * 4);
    if (this.raining) {
      this.everRained = true;
      this.sinceRain = 0;
      this.acc += this.rate * VISIBLE_PER_LOAD * dt;
      while (this.acc >= 1) {
        this.acc--;
        this.drops.push({ x: this.rand() * 1000, y: -this.rand() * 14, load: this.rand() < 1 / VISIBLE_PER_LOAD });
      }
    } else this.sinceRain += dt;

    // the one rainfall: each drop lands at the same place and the same moment in both streets
    this.drops = this.drops.filter((d) => {
      d.y += FALL_SPEED * dt;
      if (d.y < SIDEWALK_TOP) return true;
      if (d.load) {
        this.before.land(d.x);
        this.after.land(d.x);
      }
      return false;
    });
    this.before.step(dt, this.raining);
    this.after.step(dt, this.raining);
  }

  /** advance the followed drop; true when it moved to another step or finished */
  stepFollow(dt: number) {
    if (this.follow < 0) return false;
    this.followT += dt * 1000;
    if (this.followT < FOLLOW[this.follow].ms + 700) return false;
    this.nextFollow();
    return true;
  }
  nextFollow() {
    this.follow = this.follow + 1 < FOLLOW.length ? this.follow + 1 : -1;
    this.followT = 0;
  }

  /** go straight to a moment of the story, raining first if there is no water to show yet */
  jumpTo(phase: 'draining' | 'later') {
    if (phase === this.phase) return;
    if (phase === 'draining' || this.phase === 'dry') {
      // the street needs running water, and the soil needs something to hold
      this.raining = true;
      this.fastForward(6);
    }
    if (this.raining) for (let i = 0; i < 40 && this.after.stored < 0.28; i++) this.fastForward(1);
    this.raining = false;
    if (phase === 'draining') this.fastForward(0.5);
    else {
      for (let i = 0; i < 60 && this.phase !== 'later'; i++) this.fastForward(1);
      this.fastForward(6);
    }
  }

  /** run ahead without drawing */
  fastForward(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 30) this.step(1 / 30);
  }
}

const SIDEWALK_TOP = surfaceY(SIDEWALK.x0);

/** wetness of the pores beside each root segment: lights up the roots that can reach water */
export const rootWetness = (fill: number[], i: number) => {
  let w = 0;
  for (const k of ROOTS[i].slots) w = Math.max(w, fill[k]);
  return Math.max(0, Math.min(1, (w - 0.18) / 0.5));
};
