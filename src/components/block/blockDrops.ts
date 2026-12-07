import { PAVERS, PLANTED, STREET, SUBSTRATE, substrateBottom, substrateTop, surfaceY } from '../section/geometry';
import { layerAt } from './blockGeometry';

/** A drop in section coordinates; `along` (0..1) is its place along the street. */
export interface BlockDrop {
  x: number;
  y: number;
  along: number;
  stopY: number;
  /** still running over the sealed street toward the curb */
  run: boolean;
}

const COUNT = 240;

/** Illustrative drops for the underground page. Speeds are chosen to be readable, not measured. */
export class BlockDrops {
  drops: BlockDrop[] = [];

  constructor() {
    for (let i = 0; i < COUNT; i++) this.drops.push(this.spawn());
    // start with water already on its way through the ground
    for (let t = 0; t < 8; t += 0.05) this.step(0.05);
  }

  step(dt: number) {
    this.drops.forEach((d, i) => {
      if (d.run) {
        // runoff over the sealed street towards the curb, then into the planted depression
        d.x += 95 * dt;
        d.y = surfaceY(d.x) - 1;
        if (d.x >= PLANTED.x0 + 6) d.run = false;
        return;
      }
      const layer = layerAt(d.x, d.y);
      d.y += (layer === 'planted' ? 40 : layer === 'substrate' ? 16 : layer === 'surface' ? 30 : 6) * dt;
      d.x += Math.sin(d.y * 0.21 + d.along * 38) * 6 * dt;
      if (d.y > d.stopY) this.drops[i] = this.spawn();
    });
  }

  private spawn(): BlockDrop {
    const r = Math.random();
    const along = 0.01 + Math.random() * 0.98;
    if (r < 0.3) {
      const x = STREET.x0 + Math.random() * (STREET.x1 - STREET.x0);
      return { x, y: surfaceY(x) - 1, along, run: true, stopY: this.stop(PLANTED.low) };
    }
    const x = r < 0.75
      ? PLANTED.x0 + 8 + Math.random() * (PLANTED.x1 - PLANTED.x0 - 16)
      : PAVERS.x0 + 6 + Math.random() * (SUBSTRATE.x1 - PAVERS.x0 - 12);
    return { x, y: surfaceY(x) - 2, along, run: false, stopY: this.stop(x) };
  }

  /** most water is held in the substrate; a little seeps deeper */
  private stop(x: number) {
    const bottom = substrateBottom(x);
    return Math.random() < 0.18 ? bottom + 15 + Math.random() * 45 : substrateTop(x) + Math.random() * (bottom - substrateTop(x));
  }
}
