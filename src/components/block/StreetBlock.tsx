import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { DoubleSide, MathUtils, ShaderMaterial, type Group } from 'three';
import type { StreetKind } from '../compare/waterModel';
import type { LayerId } from '../section/geometry';
import { LAYER_IDS, blockGeometry, layerDrop } from './blockGeometry';

const VERTEX = `
attribute vec4 tint;
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vTint;
void main() {
  vPos = position;
  vNormal = normal;
  vTint = tint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vTint;
uniform float uAlpha;
uniform float uGlow;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 L = normalize(vec3(-0.35, 0.75, 0.55));
  float light = 0.42 + 0.58 * abs(dot(normalize(vNormal), L));
  // stony grain on every face: coarse cells, a few bright stones (offset so no flat face lies on a cell edge)
  float g = hash(floor(vPos * 3.2 + vec3(0.37, 0.41, 0.43)));
  vec3 c = vTint.rgb * light * mix(1.0, 0.72 + 0.5 * g, vTint.a);
  c += uGlow * vec3(0.18, 0.55, 0.65);
  gl_FragColor = vec4(c * uAlpha, uAlpha);
}`;

const blockMaterial = () => new ShaderMaterial({
  vertexShader: VERTEX,
  fragmentShader: FRAGMENT,
  uniforms: { uAlpha: { value: 1 }, uGlow: { value: 0 } },
  side: DoubleSide,
  premultipliedAlpha: true,
  toneMapped: false,
});

/** how far the block is pulled apart right now (0 together, 1 apart), shared with whatever is drawn on it */
export interface BlockMotion { explode: number }

interface Props {
  kind: StreetKind;
  length: number;
  focus: LayerId | null;
  /** every layer see-through */
  xray?: boolean;
  showSewer?: boolean;
  apart?: boolean;
  motion?: BlockMotion;
  reduced: boolean;
}

export function StreetBlock({ kind, length, focus, xray = false, showSewer = false, apart = false, motion, reduced }: Props) {
  const block = blockGeometry(kind, length);
  const groups = useRef<Partial<Record<LayerId, Group | null>>>({});
  const { invalidate } = useThree();
  const { materials, sewer } = useMemo(() => ({
    materials: Object.fromEntries(LAYER_IDS.map((id) => [id, blockMaterial()])) as Record<LayerId, ShaderMaterial>,
    sewer: blockMaterial(),
  }), []);
  useEffect(() => () => {
    Object.values(materials).forEach((material) => material.dispose());
    sewer.dispose();
  }, [materials, sewer]);

  useLayoutEffect(() => {
    for (const id of LAYER_IDS) {
      const material = materials[id];
      const on = id === focus;
      const ghost = xray || (focus !== null && !on);
      material.uniforms.uAlpha.value = !ghost ? 1 : !xray ? 0.16 : !focus ? 0.26 : on ? 0.55 : 0.12;
      material.uniforms.uGlow.value = on ? 0.16 : 0;
      material.transparent = ghost;
      material.depthWrite = !ghost;
      material.needsUpdate = true;
    }
    invalidate();
  }, [focus, invalidate, materials, xray]);
  useLayoutEffect(() => invalidate(), [apart, invalidate, showSewer]);

  useFrame(({ clock }, delta) => {
    if (motion) {
      const target = apart ? 1 : 0;
      const gap = Math.abs(target - motion.explode);
      motion.explode = reduced || gap < 0.002 ? target : MathUtils.damp(motion.explode, target, 4, Math.min(delta, 0.05));
      for (const id of LAYER_IDS) groups.current[id]?.position.setY(-layerDrop(id, motion.explode));
      if (gap > 0) invalidate();
    }
    if (focus && motion && !reduced) {
      materials[focus].uniforms.uGlow.value = 0.11 + 0.11 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.4));
      invalidate();
    }
  }, -2);

  return (
    <>
      {showSewer && <mesh geometry={block.sewer} material={sewer} />}
      {LAYER_IDS.map((id, i) => block.layers[id] && (
        <group key={id} ref={(group) => { groups.current[id] = group; }}>
          <mesh geometry={block.layers[id]} material={materials[id]} renderOrder={i} />
        </group>
      ))}
    </>
  );
}
