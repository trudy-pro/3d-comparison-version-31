import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, MathUtils, ShaderMaterial, Spherical, Vector3, type PerspectiveCamera } from 'three';
import { PAVERS, SIDEWALK, type LayerId } from '../section/geometry';
import { DEEP_BOTTOM, MAX_DROP, layerAt, layerDrop, worldX, worldY } from './blockGeometry';
import { BlockDrops } from './blockDrops';
import { FLOW_STEPS, LABEL_AT } from './content';
import { StreetBlock, type BlockMotion } from './StreetBlock';

export type BlockViewMode = 'layers' | 'flows';
export type CameraCommand = 'left' | 'right' | 'up' | 'down' | 'near' | 'far' | 'reset';

interface Props {
  view: BlockViewMode;
  focus: LayerId | null;
  apart: boolean;
  drops: boolean;
  reduced: boolean;
  /** HTML labels and SVG paths that are kept on the cut face */
  labels: RefObject<HTMLElement | null>;
  flows: RefObject<SVGSVGElement | null>;
  /** the panel covering part of the stage; the block is framed in what is left */
  panel: RefObject<HTMLElement | null>;
  command: RefObject<((command: CameraCommand) => void) | null>;
}

const LENGTH = 38;
const FRONT = LENGTH / 2;
const FOV = 36.87;
const DEEP = worldY(DEEP_BOTTOM);
const MIN_POLAR = 0.25;
const MAX_POLAR = 1.52;
const MIN_DISTANCE = 22;
const MAX_DISTANCE = 220;

/** three-quarter view of the whole block, or almost square onto the cut face where the paths are drawn */
const SHOTS = {
  layers: { theta: 0.42, phi: 1.02, target: [0, DEEP / 2, 4], width: 60, height: 42 },
  flows: { theta: 0.2, phi: 1.33, target: [0, DEEP / 2, FRONT], width: 31, height: 22 },
} as const;

function CameraRig({ view, apart, reduced, panel, command }: Pick<Props, 'view' | 'apart' | 'reduced' | 'panel' | 'command'>) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const { size, invalidate } = useThree();
  const flight = useRef<{ t: number; from: Spherical; to: Spherical; a: Vector3; b: Vector3 } | null>(null);
  const placed = useRef<string | null>(null);

  useLayoutEffect(() => {
    const orbit = controls.current!;
    const stacked = size.width <= 760;
    const box = panel.current?.getBoundingClientRect();
    const coveredX = box && !stacked ? size.width - box.left : 0;
    // the panel and toolbar on a phone, only the toolbar on a wide screen
    const coveredY = box && stacked ? size.height - box.top : 84;
    const top = stacked ? 130 : 60;
    camera.setViewOffset(size.width, size.height, coveredX / 2, (coveredY - top) / 2, size.width, size.height);

    const fly = (keepAngles: boolean, instant: boolean) => {
      const shot = SHOTS[view];
      const spread = apart ? MAX_DROP : 0;
      const perPixel = Math.max(shot.width / (size.width - coveredX), (shot.height + spread) / (size.height - coveredY - top));
      const distance = MathUtils.clamp((perPixel * size.height) / (2 * Math.tan(MathUtils.degToRad(FOV / 2))), MIN_DISTANCE, MAX_DISTANCE);
      const from = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      flight.current = {
        t: instant ? 1 : 0, from, a: orbit.target.clone(),
        to: new Spherical(distance, keepAngles ? from.phi : shot.phi, keepAngles ? from.theta : shot.theta),
        b: new Vector3(shot.target[0], shot.target[1] - spread / 2, shot.target[2]),
      };
      invalidate();
    };
    command.current = (action) => {
      if (action === 'reset') return fly(false, reduced);
      flight.current = null;
      const angles = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      if (action === 'left') angles.theta += 0.15;
      if (action === 'right') angles.theta -= 0.15;
      if (action === 'up') angles.phi = Math.max(MIN_POLAR, angles.phi - 0.13);
      if (action === 'down') angles.phi = Math.min(MAX_POLAR, angles.phi + 0.13);
      if (action === 'near' || action === 'far') angles.radius = MathUtils.clamp(angles.radius * (action === 'near' ? 1 / 1.12 : 1.12), MIN_DISTANCE, MAX_DISTANCE);
      camera.position.setFromSpherical(angles).add(orbit.target);
      orbit.update();
      invalidate();
    };
    // changing view picks a new angle; pulling the layers apart or resizing keeps the visitor's own
    const first = placed.current === null;
    fly(placed.current === view, first || reduced);
    placed.current = view;
    return () => { command.current = null; };
  }, [apart, camera, command, invalidate, panel, reduced, size, view]);

  useFrame((_, delta) => {
    const f = flight.current;
    if (!f) return;
    f.t = Math.min(1, f.t + Math.min(delta, 0.05) / 1.3);
    const k = 1 - (1 - f.t) ** 3;
    const orbit = controls.current!;
    orbit.target.lerpVectors(f.a, f.b, k);
    camera.position.setFromSpherical(new Spherical(
      MathUtils.lerp(f.from.radius, f.to.radius, k), MathUtils.lerp(f.from.phi, f.to.phi, k), MathUtils.lerp(f.from.theta, f.to.theta, k),
    )).add(orbit.target);
    orbit.update();
    if (f.t === 1) flight.current = null;
    invalidate();
  }, -3);

  return (
    <OrbitControls ref={controls} enablePan={false} enableDamping={!reduced} minPolarAngle={MIN_POLAR} maxPolarAngle={MAX_POLAR}
      minDistance={MIN_DISTANCE} maxDistance={MAX_DISTANCE} onStart={() => { flight.current = null; }} />
  );
}

function Drops({ motion, reduced }: { motion: BlockMotion; reduced: boolean }) {
  const { invalidate } = useThree();
  const { sim, geometry, material } = useMemo(() => {
    const sim = new BlockDrops();
    const position = new BufferAttribute(new Float32Array(sim.drops.length * 3), 3).setUsage(DynamicDrawUsage);
    return {
      sim,
      geometry: new BufferGeometry().setAttribute('position', position),
      material: new ShaderMaterial({
        uniforms: { uSize: { value: 5 } },
        vertexShader: 'uniform float uSize; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize; }',
        fragmentShader: `void main() {
          float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * 0.9;
          gl_FragColor = vec4(vec3(0.55, 0.85, 1.0) * a, a);
        }`,
        // drops show through the soil they are moving in
        transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, toneMapped: false,
      }),
    };
  }, []);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame(({ camera, gl }, delta) => {
    if (!reduced) sim.step(Math.min(delta, 0.05));
    const position = geometry.getAttribute('position') as BufferAttribute;
    sim.drops.forEach((d, i) => position.setXYZ(i, worldX(d.x),
      worldY(d.y) - layerDrop(d.run ? 'surface' : layerAt(d.x, d.y), motion.explode) + 0.05, (d.along - 0.5) * LENGTH));
    position.needsUpdate = true;
    material.uniforms.uSize.value = gl.getPixelRatio() * MathUtils.clamp(500 / camera.position.length(), 2.5, 9);
    if (!reduced) invalidate();
  });
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={20} />;
}

/** keeps the HTML labels and the drawn water paths on the cut face */
function CutFaceOverlay({ view, motion, labels, flows }: Pick<Props, 'view' | 'labels' | 'flows'> & { motion: BlockMotion }) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const project = (x: number, y: number, drop: number): [number, number] => {
      point.set(worldX(x), worldY(y) - drop, FRONT + 0.08).project(camera);
      return [(point.x * 0.5 + 0.5) * size.width, (0.5 - point.y * 0.5) * size.height];
    };
    camera.updateMatrixWorld();
    if (view === 'flows') placeFlows(flows.current, project, motion.explode);
    else placeLabels(labels.current, project, motion.explode, size.width);
  });
  return null;
}

type Project = (x: number, y: number, drop: number) => [number, number];

function placeFlows(svg: SVGSVGElement | null, project: Project, explode: number) {
  for (const step of FLOW_STEPS) {
    const g = svg?.querySelector(`[data-flow="${step.id}"]`);
    if (!g) continue;
    const onSurface = step.id === 'runoff' || step.id === 'sewer';
    const pts = step.pts.map(([x, y]) => project(x, y, layerDrop(onSurface ? 'surface' : layerAt(x, y), explode)));
    const d = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`;
    g.querySelectorAll('path').forEach((path) => path.setAttribute('d', d));
    const [x, y] = pts[Math.floor(pts.length / 2)];
    g.querySelector('.ug__badge')?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  }
}

function placeLabels(host: HTMLElement | null, project: Project, explode: number, width: number) {
  if (!host) return;
  const placed = (Object.keys(LABEL_AT) as LayerId[]).map((id) => {
    const { x, y, side } = LABEL_AT[id];
    const drop = layerDrop(id, explode);
    const [edgeX, edgeY] = project(side === 'left' ? SIDEWALK.x0 : PAVERS.x1, y, drop);
    return { id, side, anchor: project(x, y, drop), at: [edgeX + (side === 'left' ? -22 : 22), edgeY] };
  });
  // labels on one side line up and stay at least one tag apart
  for (const side of ['left', 'right'] as const) {
    const column = placed.filter((p) => p.side === side).sort((a, b) => a.at[1] - b.at[1]);
    for (let i = 1; i < column.length; i++) column[i].at[1] = Math.max(column[i].at[1], column[i - 1].at[1] + 30);
    const xs = column.map((p) => p.at[0]);
    for (const p of column) p.at[0] = side === 'left' ? Math.min(...xs) : Math.max(...xs);
  }
  for (const { id, side, anchor, at } of placed) {
    const tag = host.querySelector<HTMLElement>(`button[data-layer="${id}"]`);
    if (tag) {
      // never off the edge of a narrow screen
      const x = side === 'left' ? Math.max(at[0], tag.offsetWidth + 8) : Math.min(at[0], width - tag.offsetWidth - 8);
      tag.style.transform = `translate(${x.toFixed(1)}px, ${at[1].toFixed(1)}px) translate(${side === 'left' ? '-100%' : '0'}, -50%)`;
      at[0] = x;
    }
    const leader = host.querySelector(`g[data-layer="${id}"]`);
    const set = (el: Element | null | undefined, values: Record<string, number>) => {
      for (const [name, value] of Object.entries(values)) el?.setAttribute(name, value.toFixed(1));
    };
    set(leader?.querySelector('line'), { x1: anchor[0], y1: anchor[1], x2: at[0], y2: at[1] });
    set(leader?.querySelector('circle'), { cx: anchor[0], cy: anchor[1] });
  }
}

export default function BlockScene({ view, focus, apart, drops, reduced, labels, flows, panel, command }: Props) {
  const motion = useMemo<BlockMotion>(() => ({ explode: 0 }), []);
  const seeThrough = view === 'flows';
  return (
    <Canvas frameloop="demand" dpr={[1, 1.6]} camera={{ fov: FOV, near: 1, far: 500, position: [30, 40, 80] }} gl={{ antialias: true, alpha: true }}
      fallback={<p className="beneath__unavailable">This browser could not open the 3D view. Pick a layer to read about it.</p>}>
      <CameraRig view={view} apart={apart} reduced={reduced} panel={panel} command={command} />
      <StreetBlock kind="after" length={LENGTH} focus={focus} xray={seeThrough} showSewer={seeThrough} apart={apart} motion={motion} reduced={reduced} />
      {drops && <Drops motion={motion} reduced={reduced} />}
      <CutFaceOverlay view={view} motion={motion} labels={labels} flows={flows} />
    </Canvas>
  );
}
