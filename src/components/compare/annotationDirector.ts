import { PLANTED } from '../section/geometry';
import type { AnnotationId } from './content';
import type { ComparisonSim, Particle, StreetKind } from './waterModel';

/**
 * Lets the water decide when each annotation appears. Everything is read from the running simulation and timed on its
 * clock, so pausing the water also pauses the story. Once an annotation has appeared it stays until the reset.
 */

/** not listed: the water has not been there yet */
export type Shown = 'emerging' | 'shown';
export type Notes = Record<StreetKind, Partial<Record<AnnotationId, Shown>>>;

const some = (ps: Particle[], k: Particle['k'], where: (p: Particle) => boolean = () => true) => ps.some((p) => p.k === k && where(p));

/** In the order the water travels. Whatever is left appears in this order once the rain is long over. */
const CUES: Record<StreetKind, [AnnotationId, (sim: ComparisonSim) => boolean][]> = {
  before: [
    ['asphalt', ({ before }) => some(before.ps, 'runoff')],
    ['drain', ({ before }) => some(before.ps, 'sewer')],
    ['sewer', ({ before }) => some(before.ps, 'sewer', (p) => p.y > 265)],
    ['soil', ({ before }) => some(before.ps, 'infil', (p) => p.age > 1)],
  ],
  after: [
    ['runoff', ({ after }) => some(after.ps, 'runoff')],
    ['paving', ({ after }) => some(after.ps, 'infil', (p) => p.x > PLANTED.x1)],
    ['planted', ({ after }) => some(after.ps, 'collect', (p) => p.x > PLANTED.x0 + 10 && p.x < PLANTED.x1)],
    ['sewer', ({ after }) => some(after.ps, 'sewer', (p) => p.y > 265)],
    ['overflow', ({ after }) => some(after.ps, 'overflow')],
    ['substrate', ({ after }) => after.stored > 0.1],
    ['retention', ({ after }) => after.stored > 0.16],
    ['roots', ({ after }) => after.stored > 0.2 && some(after.ps, 'uptake')],
    ['soil', ({ after }) => some(after.ps, 'deep')],
    ['air', ({ after }) => after.stored > 0.2 && some(after.ps, 'vapour')],
  ],
};

/** seconds between two annotations */
const STAGGER = 0.4;
/** a little longer than dot, line and text take together in compare.css */
const EMERGE = 1.8;

export class AnnotationDirector {
  /** replaced, never changed, so it can be compared by reference */
  notes: Notes = { before: {}, after: {} };
  /** nothing is named until the visitor has pressed Play */
  awake = false;
  private time = 0;
  private last = -STAGGER;
  private turn: StreetKind = 'before';
  private emerging: { kind: StreetKind; id: AnnotationId; at: number }[] = [];

  step(dt: number, sim: ComparisonSim) {
    if (!this.awake) return;
    this.time += dt;
    while (this.emerging.length && this.time - this.emerging[0].at > EMERGE) {
      const { kind, id } = this.emerging.shift()!;
      this.set(kind, id, 'shown');
    }
    if (this.time - this.last < STAGGER) return;
    // the two streets take turns
    const other = this.turn === 'before' ? 'after' : 'before';
    for (const kind of [this.turn, other] as const) {
      const id = this.next(kind, sim);
      if (!id) continue;
      this.set(kind, id, 'emerging');
      this.emerging.push({ kind, id, at: this.time });
      this.last = this.time;
      this.turn = kind === 'before' ? 'after' : 'before';
      return;
    }
  }

  /** without motion: all annotations are simply there */
  showAll() {
    if (!this.awake) return;
    for (const kind of ['before', 'after'] as const) for (const [id] of CUES[kind]) if (this.notes[kind][id] !== 'shown') this.set(kind, id, 'shown');
  }

  private next(kind: StreetKind, sim: ComparisonSim) {
    return CUES[kind].find(([id, reached]) => !this.notes[kind][id] && (sim.phase === 'later' || reached(sim)))?.[0];
  }

  private set(kind: StreetKind, id: AnnotationId, shown: Shown) {
    this.notes = { ...this.notes, [kind]: { ...this.notes[kind], [id]: shown } };
  }
}
