import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { DynamicDrawUsage, InstancedMesh, MathUtils, Mesh, Object3D, SphereGeometry } from 'three';
import { treeDepths, worldX, worldY } from '../block/blockGeometry';
import { WATER } from '../compare/drawWater';
import { FOLLOW, GONE_FROM, pondDepth, type ComparisonSim, type StreetKind } from '../compare/waterModel';
import { INLET_X, PAVERS, PLANTED, SIDEWALK, SLOTS, TREE, surfaceY } from '../section/geometry';
import { pointAlong } from '../section/paths';

/** The simulation runs in section coordinates, and the block is the same section extruded, so water maps straight onto it. */
export const LENGTH = 24;
/** just in front of the cut face, where the ground shows what happens inside it */
export const FACE = LENGTH / 2 + 0.16;
export const TREE_BASE = worldY(surfaceY(TREE.x));
export const TREE_SPOTS = treeDepths(LENGTH).map((depth): [number, number] => [worldX(TREE.x), LENGTH / 2 - depth]);
const TREE_Z = TREE_SPOTS[0][1];

const volume = new SphereGeometry(1, 8, 5);
const alongStreet = (seed: number) => (seed - 0.5) * (LENGTH - 0.6);
/** a stable pseudo-random place along the street for a falling drop */
const scatter = (x: number) => {
  const n = Math.sin(x * 82.17) * 23867.25;
  return alongStreet(n - Math.floor(n));
};
/** sap climbs from the cut face back to the trunk of the first tree */
const trunkZ = (y: number) => MathUtils.lerp(FACE, TREE_Z, MathUtils.smoothstep(TREE.base + 5 - y, 0, 40));

const drainPath = FOLLOW[2].path.before.map(([x, y]): [number, number, number] => [worldX(x), worldY(y), FACE - 0.05]);
const GRATES = [LENGTH / 2 - 0.5, 0, -LENGTH / 2 + 0.5];

/** Street inlets and their connection to the sewer, the same in both streets. */
export function DrainConnection() {
  return (
    <>
      <Line points={drainPath} color="#8d99ad" lineWidth={3} transparent opacity={0.75} />
      {GRATES.map((z) => (
        <mesh key={z} position={[worldX(INLET_X), worldY(surfaceY(INLET_X)) + 0.02, z]}>
          <boxGeometry args={[0.42, 0.08, 0.9]} />
          <meshBasicMaterial color="#8794ab" />
        </mesh>
      ))}
    </>
  );
}

type Mark = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => void;

function WaterBatch({ count, color, opacity = 1, draw }: {
  count: number; color: string; opacity?: number; draw: (mark: Mark) => void;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const marker = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    mesh.current?.instanceMatrix.setUsage(DynamicDrawUsage);
  }, []);
  useFrame(() => {
    const batch = mesh.current;
    if (!batch) return;
    let index = 0;
    draw((x, y, z, sx, sy, sz) => {
      if (index === count) return;
      marker.position.set(x, y, z);
      marker.scale.set(sx, sy, sz);
      marker.updateMatrix();
      batch.setMatrixAt(index++, marker.matrix);
    });
    batch.count = index;
    batch.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[volume, undefined, count]} frustumCulled={false} renderOrder={10}>
      <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} toneMapped={false} />
    </instancedMesh>
  );
}

/** Standing water between two section positions. The ground hides whatever lies below the surface. */
function StandingWater({ x0, x1, bottom, level }: { x0: number; x1: number; bottom: number; level: () => number | null }) {
  const mesh = useRef<Mesh>(null);
  useFrame(() => {
    const y = level();
    mesh.current!.visible = y !== null && y < bottom;
    if (y === null || y >= bottom) return;
    mesh.current!.position.y = (worldY(y) + worldY(bottom)) / 2;
    mesh.current!.scale.y = worldY(y) - worldY(bottom);
  });
  return (
    <mesh ref={mesh} position-x={(worldX(x0) + worldX(x1)) / 2} scale-x={worldX(x1) - worldX(x0)} scale-z={LENGTH - 0.1} renderOrder={8}>
      <boxGeometry />
      <meshBasicMaterial color="#53c8f5" transparent opacity={0.62} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function SharedRain({ sim }: { sim: ComparisonSim }) {
  return <WaterBatch count={160} color="#86daff" opacity={0.83} draw={(mark) => {
    for (const drop of sim.drops) {
      // rain on the roof beside the street is not part of this block
      if (drop.x < SIDEWALK.x0) continue;
      mark(worldX(drop.x), worldY(drop.y), scatter(drop.x), 0.036, drop.load ? 0.24 : 0.17, 0.036);
    }
  }} />;
}

function FollowedDrop({ sim, kind }: { sim: ComparisonSim; kind: StreetKind }) {
  return <WaterBatch count={1} color="#edfeff" draw={(mark) => {
    const step = FOLLOW[sim.follow];
    if (!step || (kind === 'before' && sim.follow >= GONE_FROM)) return;
    const t = Math.min(1, sim.followT / step.ms);
    if (sim.follow === FOLLOW.length - 1 && t === 1) return;
    const [x, y] = pointAlong(step.path[kind], t * t * (3 - 2 * t));
    const inTree = kind === 'after' && sim.follow >= 4;
    mark(worldX(x), worldY(y), inTree ? trunkZ(y) : FACE, 0.25, 0.25, 0.25);
  }} />;
}

export function StreetWater({ sim, kind }: { sim: ComparisonSim; kind: StreetKind }) {
  const sponge = kind === 'after';
  return (
    <>
      <StandingWater x0={SIDEWALK.x0 + 2} x1={sponge ? PLANTED.x0 : PAVERS.x1 - 2} bottom={181} level={() => {
        const depth = pondDepth(sim[kind].pond);
        return depth > 0.2 ? surfaceY(INLET_X) - depth : null;
      }} />
      {sponge && <StandingWater x0={PLANTED.x0} x1={PLANTED.x1} bottom={195}
        level={() => (sim.after.bowl > 1 ? 194 - 17 * Math.sqrt(sim.after.bowlLevel) : null)} />}
      <WaterBatch count={420} color={WATER.runoff} opacity={0.92} draw={(mark) => {
        for (const p of sim[kind].ps) {
          if (p.k === 'runoff' || p.k === 'collect') mark(worldX(p.x), worldY(p.y), alongStreet(p.seed), 0.23, 0.056, 0.085);
        }
      }} />
      <WaterBatch count={180} color={WATER.sewer} opacity={0.9} draw={(mark) => {
        for (const p of sim[kind].ps) {
          if (p.k === 'overflow') mark(worldX(p.x), worldY(p.y), alongStreet(p.seed), 0.23, 0.055, 0.08);
          if (p.k === 'sewer') mark(worldX(p.x), worldY(p.y), FACE, 0.14, 0.15, 0.09);
        }
      }} />
      <WaterBatch count={420} color={WATER.soil} draw={(mark) => {
        for (const p of sim[kind].ps) {
          if (p.k === 'infil' || p.k === 'deep') mark(worldX(p.x), worldY(p.y), FACE, 0.085 * p.fade, 0.14 * p.fade, 0.085 * p.fade);
        }
      }} />
      {sponge && (
        <>
          <WaterBatch count={SLOTS.length} color={WATER.soil} opacity={0.68} draw={(mark) => {
            SLOTS.forEach((slot, i) => {
              const wet = sim.after.fill[i] - 0.12;
              if (wet <= 0) return;
              const size = Math.sqrt(wet) * 0.24;
              mark(worldX(slot.x), worldY(slot.y), FACE - 0.04, size, size, 0.06);
            });
          }} />
          <WaterBatch count={120} color={WATER.root} draw={(mark) => {
            for (const p of sim.after.ps) {
              if (p.k === 'uptake') mark(worldX(p.x), worldY(p.y), FACE, 0.1, 0.12, 0.085);
              if (p.k === 'sap') mark(worldX(p.x), worldY(p.y), trunkZ(p.y) + 0.22, 0.1, 0.19, 0.1);
            }
          }} />
          <WaterBatch count={120} color={WATER.vapour} opacity={0.65} draw={(mark) => {
            for (const p of sim.after.ps) {
              if (p.k !== 'vapour' || p.fade <= 0) continue;
              // v 9 rises from the crown, everything else from the damp planted strip
              const z = p.v === 9 ? TREE_Z + (p.seed - 0.5) * 2.6 : alongStreet(p.seed);
              mark(worldX(p.x), worldY(p.y), z, 0.09 * p.fade, 0.16 * p.fade, 0.09 * p.fade);
            }
          }} />
        </>
      )}
      <FollowedDrop sim={sim} kind={kind} />
    </>
  );
}
