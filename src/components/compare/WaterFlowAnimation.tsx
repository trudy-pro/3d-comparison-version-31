import { useEffect, useRef } from 'react';
import { drawWater } from './drawWater';
import { SCENE } from './scene';
import type { ComparisonSim, StreetKind } from './waterModel';

export type Draw = () => void;

/**
 * Canvas with the moving water of one street. It owns no clock: the page steps the shared simulation
 * once per frame and then calls every registered draw function, so both streets always show the same moment.
 */
export function WaterFlowAnimation({ sim, kind, register }: {
  sim: ComparisonSim;
  kind: StreetKind;
  register: (draw: Draw) => () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = 0;
    const draw = () => {
      if (!width) return;
      const ratio = canvas.width / SCENE.w;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, -SCENE.x * ratio, 0);
      drawWater(ctx, sim, kind, width / SCENE.w);
    };
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round((width * dpr * SCENE.h) / SCENE.w);
      draw();
    });
    resize.observe(canvas);
    const unregister = register(draw);
    return () => {
      resize.disconnect();
      unregister();
    };
  }, [sim, kind, register]);

  return <canvas ref={ref} className="cmp-water" aria-hidden="true" />;
}
