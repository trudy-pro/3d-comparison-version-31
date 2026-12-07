import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { RainLevel } from '../../rain';
import { ThemeToggle } from '../ThemeToggle';
import { AnnotationDirector, type Notes } from './annotationDirector';
import { ConventionalStreet } from './ConventionalStreet';
import { AT_LIMIT, VERDICT, type AnnotationId } from './content';
import { RainfallControls } from './RainfallControls';
import { RainJourney } from './RainJourney';
import { SciencePanel } from './SciencePanel';
import { SpongeCityStreet } from './SpongeCityStreet';
import type { Draw } from './WaterFlowAnimation';
import { ComparisonSim, FOLLOW, type Phase, type StreetKind } from './waterModel';
import './compare.css';

export type View = StreetKind | 'compare';
const CompareStreets3D = lazy(() => import('../comparison3d/CompareStreets3D').then((module) => ({ default: module.CompareStreets3D })));
const VIEWS: [View, string][] = [['before', 'Before'], ['compare', 'Compare'], ['after', 'After']];

/** What the interface needs to know about the simulation; everything else is drawn straight from it. */
interface Snapshot { played: boolean; phase: Phase; follow: number; limit: Record<StreetKind, boolean>; notes: Notes }
const read = (sim: ComparisonSim, director: AnnotationDirector): Snapshot => ({
  played: director.awake,
  notes: director.notes,
  phase: sim.phase,
  follow: sim.follow,
  limit: { before: sim.raining && sim.before.pond > 40, after: sim.raining && sim.after.bowlLevel > 0.9 },
});
const same = (a: Snapshot, b: Snapshot) =>
  a.played === b.played && a.notes === b.notes && a.phase === b.phase && a.follow === b.follow && a.limit.before === b.limit.before && a.limit.after === b.limit.after;

interface Props {
  level: RainLevel;
  onLevel: (level: RainLevel) => void;
  threeDimensional: boolean;
  onClose: () => void;
}

export function StreetComparison({ level, onLevel, threeDimensional, onClose }: Props) {
  const [sim] = useState(() => new ComparisonSim());
  const director = useRef<AnnotationDirector>(null!);
  director.current ??= new AnnotationDirector();
  const [view, setView] = useState<View>('compare');
  const [selected, setSelected] = useState<AnnotationId | null>(null);
  const [raining, setRaining] = useState(false);
  const [paused, setPaused] = useState(false);
  const [snap, setSnap] = useState(() => read(sim, director.current));
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const heading = useRef<HTMLHeadingElement>(null);
  const science = useRef<HTMLDialogElement>(null);
  const draws = useRef(new Set<Draw>());
  const idle = !raining && snap.phase === 'dry' && snap.follow < 0;

  const register = useCallback((draw: Draw) => {
    draws.current.add(draw);
    draw();
    return () => void draws.current.delete(draw);
  }, []);
  const refresh = useCallback(() => {
    draws.current.forEach((draw) => draw());
    if (reduced) director.current.showAll();
    const next = read(sim, director.current);
    setSnap((now) => (same(now, next) ? now : next));
  }, [reduced, sim]);

  /* one clock for both streets */
  useEffect(() => {
    if (idle || paused || reduced) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // small steps keep the motion stable when frames are slow
      for (let left = dt; left > 0; left -= 0.04) sim.step(Math.min(0.04, left));
      // the labels wait while one drop is being followed
      if (sim.follow < 0) director.current.step(dt, sim);
      sim.stepFollow(dt);
      refresh();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [idle, paused, reduced, refresh, sim]);

  useEffect(() => {
    sim.level = level;
    if (reduced && sim.raining) {
      sim.fastForward(30);
      refresh();
    }
  }, [level, reduced, refresh, sim]);

  const rain = useCallback((on: boolean) => {
    sim.raining = on;
    setRaining(on);
    setPaused(false);
    // without motion, each state is shown as a still picture
    if (reduced) sim.fastForward(on ? 40 : 25);
    refresh();
  }, [reduced, refresh, sim]);

  /* arrive before the rain: nothing moves and nothing is named until the visitor starts it */
  useEffect(() => {
    const opener = document.activeElement;
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener !== document.body) requestAnimationFrame(() => opener.focus({ preventScroll: true }));
    };
  }, []);
  // without motion there is no reveal to wait for
  useEffect(() => {
    if (reduced) refresh();
  }, [reduced, refresh]);

  /* before Play this only chooses the weather, afterwards it makes it rain, in both streets at once */
  const chooseLevel = (next: RainLevel) => {
    sim.level = next;
    onLevel(next);
    if (!director.current.awake) return;
    if (!raining) rain(true);
    setPaused(false);
  };
  const jumpTo = (phase: Exclude<Phase, 'dry'>) => {
    director.current.awake = true;
    if (phase === 'rain') {
      if (!raining) rain(true);
    } else sim.jumpTo(phase);
    sim.follow = -1;
    setRaining(sim.raining);
    setPaused(false);
    refresh();
  };
  /* continues where it was paused, otherwise lets it rain */
  const play = () => {
    director.current.awake = true;
    if (paused) setPaused(false);
    else if (!raining) rain(true);
    refresh();
  };
  const reset = () => {
    sim.reset();
    director.current = new AnnotationDirector();
    sim.raining = false;
    setRaining(false);
    setPaused(false);
    setSelected(null);
    refresh();
  };
  const follow = (step: number) => {
    sim.follow = step;
    // reduced motion shows where the drop ends up in each step
    sim.followT = reduced && step >= 0 ? FOLLOW[step].ms * 0.6 : 0;
    setPaused(false);
    refresh();
  };
  const next = () => follow(sim.follow + 1 < FOLLOW.length ? sim.follow + 1 : -1);

  const status = (kind: StreetKind) =>
    snap.limit[kind] ? AT_LIMIT[kind] : VERDICT[kind][snap.phase];
  const street = { sim, register, selected, onSelect: setSelected, step: snap.follow, notes: snap.notes, paused };

  return (
    <main className="cmp" aria-labelledby="cmp-title" onKeyDown={(event) => {
      if (event.defaultPrevented || event.key !== 'Escape') return;
      event.stopPropagation();
      if (snap.follow >= 0) follow(-1);
      else if (selected) setSelected(null);
      else onClose();
    }}>
      <div className="cmp-page">
        <header className="cmp-head">
          <div className="cmp-head__row">
            <p className="eyebrow">Sponge City Lab · Therwilerstrasse, Basel</p>
            <nav aria-label="Other views">
              <a className="sx-chip" href="#underground">Underground layers</a>
              <a className="sx-chip" href="#compare-2d" aria-current={!threeDimensional ? 'page' : undefined}>2D comparison</a>
              <a className="sx-chip" href="#compare-3d" aria-current={threeDimensional ? 'page' : undefined}>3D comparison</a>
              <ThemeToggle />
            </nav>
          </div>
          <div className="cmp-head__row cmp-head__row--title">
            <div>
              <h1 id="cmp-title" ref={heading} tabIndex={-1}>Same rainfall. Different outcomes.</h1>
              <p>{view === 'compare' ? 'Explore how street design changes where rainwater goes.' : 'Explore how the design of a street changes where rainwater goes.'}</p>
            </div>
            <div className={`segmented ${view === 'compare' ? 'is-compare' : ''}`} role="group" aria-label="Streets shown">
              {VIEWS.map(([key, name]) => <button key={key} type="button" aria-pressed={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>
                {key === 'compare' && view === 'compare' && <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4.5 2v12M2 4.5h5v7H2zM11.5 2v12M9.5 4l2-2 2 2M9.5 12l2 2 2-2" /></svg>}
                {name}
              </button>)}
            </div>
          </div>
        </header>

        <RainJourney view={view} sim={sim} register={register} phase={snap.phase} limit={snap.limit} paused={paused} reduced={reduced} onGo={jumpTo} />

        {threeDimensional ? (
          <Suspense fallback={<p role="status">Loading the 3D streets…</p>}>
            <CompareStreets3D {...street} view={view} reduced={reduced} phase={snap.phase}
              messages={{ before: status('before'), after: status('after') }} />
          </Suspense>
        ) : (
          <div className={`cmp-streets is-${view}`}>
            <ConventionalStreet {...street} status={status('before')} hidden={view === 'after'} />
            <SpongeCityStreet {...street} status={status('after')} hidden={view === 'before'} />
          </div>
        )}

        <RainfallControls
          raining={raining && snap.played} paused={paused} idle={idle} level={level} reduced={reduced}
          following={snap.follow >= 0}
          onPlay={play} onPause={() => setPaused(!paused)} onReset={reset} onLevel={chooseLevel}
          onFollow={() => follow(0)} onNext={next} onEndFollow={() => follow(-1)}
          onScience={() => science.current?.showModal()}
        />
      </div>
      <SciencePanel ref={science} level={level} phase={snap.phase} />
    </main>
  );
}
