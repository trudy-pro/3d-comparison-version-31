import { BufferGeometry, Float32BufferAttribute } from 'three';
import { conventionalY, type StreetKind } from '../compare/waterModel';
import {
  FOUNDATION_BOTTOM, GROUND, INLET_X, PAVERS, PLANTED, ROOTZONE, SEWER, SIDEWALK, STREET, SUBSTRATE, TREE,
  substrateBottom, substrateTop, surfaceY, type LayerId,
} from '../section/geometry';

/**
 * The street section extruded into a 3D block. It uses the same geometry as the 2D section, so a section
 * point (x, y) means the same place in every view. Stylised, not a survey: widths are approximate and
 * depths are exaggerated so the thin layers stay readable.
 *
 * World axes: X crosses the street, Y points up, and the cut face looks towards +Z.
 */
export const DEPTH_EXAGGERATION = 2.2;
/** section units to metres across the street, and to metres of (exaggerated) depth */
const SX = 0.024;
const SY = 0.022 * DEPTH_EXAGGERATION;
const MID_X = (SIDEWALK.x0 + PAVERS.x1) / 2;
export const DEEP_BOTTOM = 380;
export const BLOCK_WIDTH = (PAVERS.x1 - SIDEWALK.x0) * SX;

export const worldX = (x: number) => (x - MID_X) * SX;
export const worldY = (y: number) => (GROUND - y) * SY;

type XYZ = [number, number, number];
type Tint = [r: number, g: number, b: number, grain: number];
type Profile = (x: number) => number;

export const LAYER_IDS: LayerId[] = ['surface', 'foundation', 'planted', 'substrate', 'rootzone', 'deep'];
/** layers a conventional street has too */
export const CONVENTIONAL_LAYERS: LayerId[] = ['surface', 'foundation', 'deep'];

/** order in which layers separate when the block is pulled apart (0 stays put) */
const DROP_ORDER: Record<LayerId, number> = { surface: 0, planted: 0, foundation: 1, substrate: 2, rootzone: 3, deep: 4 };
export const layerDrop = (id: LayerId, explode: number) => DROP_ORDER[id] * 3.2 * explode;
export const MAX_DROP = layerDrop('deep', 1);

const COLORS: Record<LayerId, Tint> = {
  surface: [0.27, 0.3, 0.35, 0.25],
  foundation: [0.36, 0.34, 0.31, 0.75],
  planted: [0.25, 0.36, 0.22, 0.35],
  substrate: [0.42, 0.34, 0.26, 0.9],
  rootzone: [0.62, 0.47, 0.32, 0.55],
  deep: [0.15, 0.12, 0.1, 0.4],
};

/** street trees along the planted strip, in metres behind the cut face */
export const treeDepths = (length: number) => [3.2, 15, 27].filter((d) => d < length - 4);

/** which layer a point of the sponge-city section is in */
export function layerAt(x: number, y: number): LayerId {
  if (x >= PLANTED.x0 && x <= PLANTED.x1 && y < surfaceY(x) + 22) return 'planted';
  if (x >= SUBSTRATE.x0 && x <= SUBSTRATE.x1 && y >= substrateTop(x) && y <= substrateBottom(x)) return 'substrate';
  if (x >= PAVERS.x0 && y < 194) return 'surface';
  if (y < GROUND + 6) return 'surface';
  return 'deep';
}

class Builder {
  private position: number[] = [];
  private normal: number[] = [];
  private tint: number[] = [];

  private tri(a: XYZ, b: XYZ, c: XYZ, tint: Tint) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...n) || 1;
    for (const v of [a, b, c]) {
      this.position.push(...v);
      this.normal.push(n[0] / l, n[1] / l, n[2] / l);
      this.tint.push(...tint);
    }
  }

  private quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, tint: Tint) {
    this.tri(a, b, c, tint);
    this.tri(a, c, d, tint);
  }

  /** a section band between top(x) and bottom(x), extruded from z0 to z1 */
  prism(x0: number, x1: number, top: Profile, bottom: Profile, z0: number, z1: number, tint: Tint) {
    // shared sample positions keep neighbouring layers flush
    const xs = [x0];
    for (let x = (Math.floor(x0 / 8) + 1) * 8; x < x1; x += 8) xs.push(x);
    xs.push(x1);
    // profiles step at zone edges: read them just inside the band
    const inside = (x: number) => Math.min(x1 - 1e-6, Math.max(x0 + 1e-6, x));
    const at = (x: number, f: Profile, z: number): XYZ => [worldX(x), worldY(f(inside(x))), z];
    const thickness = (x: number) => bottom(inside(x)) - top(inside(x));
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, b] = [xs[i], xs[i + 1]];
      if (thickness(a) < 0.2 && thickness(b) < 0.2) continue;
      for (const f of [top, bottom]) this.quad(at(a, f, z0), at(b, f, z0), at(b, f, z1), at(a, f, z1), tint);
      for (const z of [z0, z1]) this.quad(at(a, top, z), at(b, top, z), at(b, bottom, z), at(a, bottom, z), tint);
    }
    for (const x of [x0, x1]) this.quad(at(x, top, z0), at(x, top, z1), at(x, bottom, z1), at(x, bottom, z0), tint);
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('tint', new Float32BufferAttribute(this.tint, 4));
    return geometry;
  }
}

export interface BlockGeometry {
  layers: Partial<Record<LayerId, BufferGeometry>>;
  /** combined sewer and inlet shaft */
  sewer: BufferGeometry;
}

function buildBlock(kind: StreetKind, length: number): BlockGeometry {
  const sponge = kind === 'after';
  const ground = sponge ? surfaceY : conventionalY;
  const back = -length / 2;
  const front = length / 2;
  const layer = (id: LayerId, add: (builder: Builder, tint: Tint) => void) => {
    const builder = new Builder();
    add(builder, COLORS[id]);
    return builder.build();
  };
  /** the same band, split where its outline steps */
  const bands = (b: Builder, edges: number[], top: Profile, bottom: Profile, tint: Tint) => {
    for (let i = 0; i < edges.length - 1; i++) b.prism(edges[i], edges[i + 1], top, bottom, back, front, tint);
  };
  const sealed = [SIDEWALK.x0, STREET.x0, STREET.x1];
  const under: Profile = (x) => ground(x) + 5;

  const layers: BlockGeometry['layers'] = {
    surface: layer('surface', (b, tint) => {
      bands(b, sealed, ground, under, tint);
      // the far side: permeable paving, or plain concrete on the conventional street
      if (!sponge) bands(b, [STREET.x1, PAVERS.x1], ground, under, [0.38, 0.39, 0.41, 0.15]);
      else b.prism(PAVERS.x0, PAVERS.x1, () => GROUND, () => 194, back, front, [0.38, 0.38, 0.4, 0.55]);
    }),
    foundation: layer('foundation', (b, tint) => {
      bands(b, sponge ? [SIDEWALK.x0, STREET.x0, SUBSTRATE.x0, PLANTED.x0] : [...sealed, PAVERS.x1], under,
        (x) => (sponge && x >= SUBSTRATE.x0 ? substrateTop(x) : FOUNDATION_BOTTOM), tint);
    }),
    deep: layer('deep', (b, tint) => {
      bands(b, sponge ? [SIDEWALK.x0, SUBSTRATE.x0, SUBSTRATE.x1, PAVERS.x1] : [SIDEWALK.x0, PAVERS.x1],
        (x) => (!sponge || x < SUBSTRATE.x0 ? FOUNDATION_BOTTOM : x > SUBSTRATE.x1 ? 194 : substrateBottom(x)),
        () => DEEP_BOTTOM, tint);
    }),
  };

  if (sponge) {
    const trees = treeDepths(length).map((depth) => front - depth);
    layers.planted = layer('planted', (b, tint) => {
      b.prism(PLANTED.x0, PLANTED.x1, surfaceY, (x) => surfaceY(x) + 22, back, front, tint);
      // short trunk stubs, so the roots below have something to belong to
      const base = surfaceY(TREE.x);
      for (const z of trees) b.prism(TREE.x - 7, TREE.x + 7, () => base - 38, () => base, z - 0.22, z + 0.22, [0.34, 0.24, 0.15, 0.2]);
    });
    layers.substrate = layer('substrate', (b, tint) => {
      bands(b, [SUBSTRATE.x0, PLANTED.x0, PLANTED.x1, SUBSTRATE.x1], substrateTop, substrateBottom, tint);
    });
    layers.rootzone = layer('rootzone', (b, tint) => {
      const half = (x: number) => ROOTZONE.ry * Math.sqrt(Math.max(0, 1 - ((x - ROOTZONE.cx) / ROOTZONE.rx) ** 2));
      trees.forEach((z, i) => b.prism(
        ROOTZONE.cx - ROOTZONE.rx, ROOTZONE.cx + ROOTZONE.rx,
        (x) => Math.max(ROOTZONE.cy - half(x), substrateTop(x) + 1),
        (x) => Math.min(ROOTZONE.cy + half(x), substrateBottom(x) - 1),
        // the first tree's roots reach the cut face so they can be seen without pulling the block apart
        z - 3.6, i === 0 ? front + 0.06 : z + 3.6, tint,
      ));
    });
  }

  const pipe = new Builder();
  const half = (x: number) => Math.sqrt(Math.max(0, SEWER.r ** 2 - (x - SEWER.x) ** 2));
  pipe.prism(SEWER.x - SEWER.r, SEWER.x + SEWER.r, (x) => SEWER.y - half(x), (x) => SEWER.y + half(x), back, front + 0.08, [0.5, 0.55, 0.62, 0.15]);
  pipe.prism(INLET_X - 6, INLET_X + 6, () => 178, () => 214, front - 1.5, front - 0.9, [0.45, 0.5, 0.56, 0.15]);
  return { layers, sewer: pipe.build() };
}

const cache = new Map<string, BlockGeometry>();
/** built once per street and length, then shared by every view */
export function blockGeometry(kind: StreetKind, length: number) {
  const key = `${kind}:${length}`;
  let block = cache.get(key);
  if (!block) cache.set(key, block = buildBlock(kind, length));
  return block;
}
