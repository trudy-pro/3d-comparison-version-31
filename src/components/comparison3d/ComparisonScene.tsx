import { Edges, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Group, MathUtils, OrthographicCamera, Spherical, Vector3 } from 'three';
import { StreetPlanting } from '../beneath/StreetModel';
import { DEEP_BOTTOM, worldX, worldY } from '../block/blockGeometry';
import { StreetBlock } from '../block/StreetBlock';
import { ANNOTATIONS, IN_BOTH, type AnnotationId } from '../compare/content';
import type { View } from '../compare/StreetComparison';
import type { ComparisonSim } from '../compare/waterModel';
import { FOUNDATION_BOTTOM, INLET_X, PAVERS, PLANTED, ROOTZONE, SEWER, SIDEWALK, STREET, SUBSTRATE, TREE, type LayerId } from '../section/geometry';
import { DrainConnection, FACE, LENGTH, SharedRain, StreetWater, TREE_BASE, TREE_SPOTS } from './ComparisonWater';

export type ViewCommand = 'left' | 'right' | 'up' | 'down' | 'near' | 'far' | 'reset';

interface Props {
  sim: ComparisonSim;
  register: (draw: () => void) => () => void;
  selected: AnnotationId | null;
  view: View;
  layer: LayerId | null;
  reduced: boolean;
  stacked: boolean;
  command: RefObject<((command: ViewCommand) => void) | null>;
}

const TARGET: [number, number, number] = [0, -2.4, 0];
const HOME: [number, number, number] = [17, 13.2, 37];
/** world units that stay in view at zoom 1 */
const FRAME = { width: 32, height: 26 };
const MIN_POLAR = 0.8;
const MAX_POLAR = 1.48;
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.8;

/** the existing trees, sized so their crowns reach where the simulation releases vapour */
const TREE_SCALE = 1.28;
const TREE_ROOTS = TREE_SPOTS.map(([x, z]): [number, number] => [x / TREE_SCALE, z / TREE_SCALE]);

type Box = { position: [number, number, number]; size: [number, number, number] };
/** a box around part of the section, along the whole block unless a depth range is given */
function sectionBox(x0: number, x1: number, y0: number, y1: number, z0 = -LENGTH / 2, z1 = LENGTH / 2): Box {
  return {
    position: [worldX((x0 + x1) / 2), worldY((y0 + y1) / 2), (z0 + z1) / 2],
    size: [worldX(x1) - worldX(x0) + 0.06, worldY(y0) - worldY(y1) + 0.06, z1 - z0 + 0.16],
  };
}
const ROAD = sectionBox(STREET.x0, STREET.x1, 173, 183);
const STORAGE = sectionBox(SUBSTRATE.x0, SUBSTRATE.x1, 194, 313);
const FOCUS: Record<AnnotationId, Box> = {
  soil: sectionBox(SIDEWALK.x0, PAVERS.x1, FOUNDATION_BOTTOM, DEEP_BOTTOM),
  asphalt: ROAD,
  runoff: ROAD,
  sewer: sectionBox(SEWER.x - 22, SEWER.x + 22, SEWER.y - 22, SEWER.y + 22, FACE - 0.4, FACE),
  retention: STORAGE,
  substrate: STORAGE,
  roots: sectionBox(ROOTZONE.cx - ROOTZONE.rx, ROOTZONE.cx + ROOTZONE.rx, 196, ROOTZONE.cy + ROOTZONE.ry),
  paving: sectionBox(PAVERS.x0, PAVERS.x1, 175, 194),
  planted: sectionBox(PLANTED.x0, PLANTED.x1, 176, 216),
  drain: sectionBox(INLET_X - 12, INLET_X + 12, 172, 236, FACE - 1.2, FACE),
  overflow: sectionBox(INLET_X - 12, PLANTED.x0 + 14, 168, 182, FACE - 1.2, FACE),
  air: sectionBox(TREE.x - 110, TREE.x + 110, 30, 120, TREE_SPOTS[0][1] - 2.6, TREE_SPOTS[0][1] + 2.6),
};

function Highlight({ box, color }: { box: Box; color: string }) {
  return (
    <mesh position={box.position}>
      <boxGeometry args={box.size} />
      <meshBasicMaterial visible={false} />
      <Edges color={color} />
    </mesh>
  );
}

function ComparisonWorld({ sim, register, selected, layer, stacked, reduced, view, command }: Props) {
  const before = useRef<Group>(null);
  const after = useRef<Group>(null);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, gl, invalidate } = useThree();
  const sharedCamera = camera as OrthographicCamera;

  useLayoutEffect(() => register(invalidate), [invalidate, register]);

  useLayoutEffect(() => {
    const orbit = controls.current!;
    const offset = new Vector3();
    const angles = new Spherical();
    command.current = (action) => {
      if (action === 'reset') {
        sharedCamera.position.set(...HOME);
        orbit.target.set(...TARGET);
        sharedCamera.zoom = 1;
      } else if (action === 'near' || action === 'far') {
        sharedCamera.zoom = MathUtils.clamp(sharedCamera.zoom * (action === 'near' ? 1.12 : 1 / 1.12), MIN_ZOOM, MAX_ZOOM);
      } else {
        angles.setFromVector3(offset.copy(sharedCamera.position).sub(orbit.target));
        if (action === 'left') angles.theta += 0.15;
        if (action === 'right') angles.theta -= 0.15;
        if (action === 'up') angles.phi -= 0.13;
        if (action === 'down') angles.phi += 0.13;
        sharedCamera.position.copy(orbit.target).add(offset.setFromSpherical(angles));
      }
      sharedCamera.updateProjectionMatrix();
      orbit.update();
      invalidate();
    };
    command.current('reset');
    return () => { command.current = null; };
  }, [command, invalidate, sharedCamera]);

  // One camera and one rainfall are drawn into both viewports. Only the street and its water change.
  useFrame(({ size, scene }) => {
    const split = view === 'compare';
    const width = split && !stacked ? Math.floor(size.width / 2) : size.width;
    const height = stacked ? Math.floor(size.height / 2) : size.height;
    const scale = Math.min(width / FRAME.width, height / FRAME.height);
    if (scale <= 0) return;
    sharedCamera.left = -width / (2 * scale);
    sharedCamera.right = width / (2 * scale);
    sharedCamera.top = height / (2 * scale);
    sharedCamera.bottom = -height / (2 * scale);
    sharedCamera.updateProjectionMatrix();

    const render = (kind: 'before' | 'after', x: number, y: number) => {
      before.current!.visible = kind === 'before';
      after.current!.visible = kind === 'after';
      gl.setViewport(x, y, width, height);
      gl.setScissor(x, y, width, height);
      gl.render(scene, sharedCamera);
    };

    gl.setScissorTest(false);
    gl.clear();
    gl.setScissorTest(true);
    if (view !== 'after') render('before', 0, stacked ? size.height - height : 0);
    if (view !== 'before') render('after', split && !stacked ? size.width - width : 0, 0);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);

  return (
    <>
      <hemisphereLight args={['#c9d7f0', '#3a2e23', 1.75]} />
      <directionalLight position={[-19, 32, 14]} intensity={2.05} color="#fff1dc" />
      <directionalLight position={[19, 10, -14]} intensity={0.7} color="#6fb6ff" />
      <DrainConnection />
      <SharedRain sim={sim} />
      <group ref={before}>
        <StreetBlock kind="before" length={LENGTH} focus={layer} showSewer reduced={reduced} />
        <StreetWater kind="before" sim={sim} />
        {selected && IN_BOTH.includes(selected) && <Highlight key={selected} box={FOCUS[selected]} color="#75f0ff" />}
      </group>
      <group ref={after}>
        <StreetBlock kind="after" length={LENGTH} focus={layer} showSewer reduced={reduced} />
        <group position-y={TREE_BASE} scale={TREE_SCALE}><StreetPlanting trees={TREE_ROOTS} shrubs={false} /></group>
        <StreetWater kind="after" sim={sim} />
        {selected && (IN_BOTH.includes(selected) || ANNOTATIONS.after.some(({ id }) => id === selected)) &&
          <Highlight key={selected} box={FOCUS[selected]} color="#81f4bf" />}
      </group>
      <OrbitControls ref={controls} domElement={gl.domElement} enablePan={false} enableDamping={!reduced}
        target={TARGET} minAzimuthAngle={-0.98} maxAzimuthAngle={0.98}
        minPolarAngle={MIN_POLAR} maxPolarAngle={MAX_POLAR} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} />
    </>
  );
}

export default function ComparisonScene(props: Props) {
  return (
    <Canvas orthographic frameloop="demand" dpr={[1, 1.65]} camera={{ position: HOME, near: 0.1, far: 160 }}
      gl={{ antialias: true, alpha: true }}
      fallback={<p className="compare3d-loading" role="status">3D is unavailable in this browser. Switch to the 2D comparison to see the water move.</p>}>
      <ComparisonWorld {...props} />
    </Canvas>
  );
}
