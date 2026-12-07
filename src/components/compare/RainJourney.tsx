import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Draw } from './WaterFlowAnimation';
import { JUST_AFTER, SpongeWater, type ComparisonSim, type Phase, type StreetKind } from './waterModel';

type Moment = Exclude<Phase, 'dry'>;

const AIRFLOW = ['M21.5 11h3.8a2.2 2.2 0 1 0-2.1-2.9', 'M21.5 16h7', 'M21.5 21h3.8a2.2 2.2 0 1 1-2.1 2.9'];
const CLOUD = (
  <>
    <path d="M9.5 19.5a5.5 5.5 0 0 1 .6-11 7 7 0 0 1 13.1 2.1 4.5 4.5 0 0 1-.7 8.9z" />
    {[11, 16.5, 22].map((x, i) => <path key={x} className="cmp-journey__rain" style={{ '--i': i } as CSSProperties} d={`M${x} 23.5l-1 3.5`} />)}
  </>
);
const DRAIN = (
  <>
    <path d="M4.5 9.5h23M13 9.5v3M16 9.5v3M19 9.5v3" />
    <path className="cmp-journey__fall" pathLength="1" d="M16 15v6" />
    <path d="M5 21.5h8M19 21.5h8M5 28h22" />
    <path className="cmp-journey__pipe" d="M6 24.8h20" />
  </>
);
const RETAIN = (
  <>
    <path className="cmp-journey__drop" d="M16 4c1.9 2.4 3.1 4 3.1 5.6a3.1 3.1 0 0 1-6.2 0c0-1.6 1.2-3.2 3.1-5.6z" />
    <path d="M4.5 17h7M20.5 17h7" />
    <path d="M6 22c2.5 0 2.5 1.5 5 1.5s2.5-1.5 5-1.5 2.5 1.5 5 1.5 2.5-1.5 5-1.5M9.5 26.5c1.6 0 1.6 1.2 3.25 1.2s1.65-1.2 3.25-1.2 1.6 1.2 3.25 1.2 1.65-1.2 3.25-1.2" />
    <ellipse className="cmp-journey__ripple" cx="16" cy="20" rx="13" ry="6" />
    <ellipse className="cmp-journey__ripple is-second" cx="16" cy="20" rx="13" ry="6" />
  </>
);
const LITTLE = (
  <>
    <path className="cmp-journey__wisp" d="M16 9.5c-1.5-1.3 1.5-2.5 0-4.5" />
    <path d="M4.5 13h23" />
    <path className="cmp-journey__rest" d="M16 17c1.2 1.5 1.9 2.5 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-.9.7-1.9 1.9-3.4z" />
    <path d="M7.5 19h2.5M22 19h2.5M10.5 25.5h2.5M19 25.5h2.5" />
  </>
);
const TREE = (
  <>
    <path d="M11.5 27.5V15.5M11.5 21l3.5-3" />
    <path d="M8 21.5a5 5 0 0 1-2.3-9 6 6 0 0 1 11.7-1.8 5 5 0 0 1 .6 9.3" />
    {AIRFLOW.map((d, i) => (
      <g key={d} style={{ '--i': i } as CSSProperties}>
        <path className="cmp-journey__still" d={d} />
        <path className="cmp-journey__air" pathLength="1" d={d} />
      </g>
    ))}
  </>
);

interface Step {
  key: Moment;
  label: string;
  text: string;
  /** instead of `text`, while the rain is more than the street can take */
  limit?: string;
  icon: ReactNode;
}

/** One rainfall, two paths. Both rows are always at the same moment. */
const JOURNEYS: Record<StreetKind, { name: string; steps: Step[] }> = {
  before: {
    name: 'Conventional street',
    steps: [
      {
        key: 'rain', label: 'Rain falls', icon: CLOUD,
        text: 'Rain runs quickly over sealed surfaces towards the drain.',
        limit: 'Rain arrives faster than the drain can take it, so water stands on the street.',
      },
      {
        key: 'draining', label: 'Water drains away', icon: DRAIN,
        text: 'Most of the water leaves through the drain. Little of it reaches the soil.',
      },
      {
        key: 'later', label: 'Little water remains', icon: LITTLE,
        text: 'Hours to days later, little stored water is left for plants or for cooling the air.',
      },
    ],
  },
  after: {
    name: 'Sponge-city street',
    steps: [
      {
        key: 'rain', label: 'Rain falls', icon: CLOUD,
        text: 'The same rain is led to planted ground, where much of it can soak in.',
        limit: 'The ground is nearly full, so extra rain overflows to the drain.',
      },
      {
        key: 'draining', label: 'Water is retained', icon: RETAIN,
        text: 'Instead of flowing away, some of the rain finds a place beneath the surface.',
      },
      {
        key: 'later', label: 'Trees help cool the street', icon: TREE,
        text: 'Over hours to days, stored water nourishes the trees and gradually returns to the air, helping cool the street.',
      },
    ],
  },
};

/** Comparing: one timeline for both streets, with the icons and the water of the sponge-city street. */
const SHARED: Record<Moment, { title: string; text: string }> = {
  rain: { title: 'During the rain', text: 'Rain falls and starts to flow' },
  draining: { title: 'After the rain', text: 'Water soaks in and is stored' },
  later: { title: 'Hours to days later', text: 'Trees use the water and cool the street' },
};

const DRY = SpongeWater.START.reduce((a, b) => a + b, 0) / SpongeWater.START.length;
/** how full the pores are, above dry, when the first line has almost arrived */
const FULL = 0.24;

const share = (n: number) => Math.max(0, Math.min(1, n));
/** both lines set off together, with the first water on the surface */
const setOff = (surfaceWater: number) => 0.1 * share(surfaceWater / 6);

/**
 * How far the water has come on the two lines, read from each street's own water.
 * `peak` is the most water that stood or ran on the conventional street in this rain.
 */
function progress(sim: ComparisonSim, kind: StreetKind, peak: number): [number, number] {
  const { before, after, phase } = sim;
  if (phase === 'dry') return [0, 0];
  if (phase === 'later') return [1, 1];
  if (kind === 'before') {
    // quickly into the drain, then empty as soon as the street is
    return phase === 'rain' ? [setOff(before.surfaceWater) + 0.9 * share(before.sewer / 0.15), 0] : [1, 1 - share(before.surfaceWater / peak)];
  }
  // slowly into the pores, then towards the roots
  return phase === 'rain' ? [setOff(after.surfaceWater) + 0.8 * share((after.stored - DRY) / FULL), 0] : [1, 0.9 * share(sim.sinceRain / JUST_AFTER)];
}

interface Props {
  sim: ComparisonSim;
  register: (draw: Draw) => () => void;
  phase: Phase;
  /** streets that have reached what they can take */
  limit: Record<StreetKind, boolean>;
  paused: boolean;
  reduced: boolean;
  onGo: (moment: Moment) => void;
}

/** The journey of the water, for the streets on show. The simulation moves it along, and each step can be chosen. */
export function RainJourney({ view, ...props }: Props & { view: StreetKind | 'compare' }) {
  return (
    <div className={`cmp-journeys ${view === 'compare' ? 'is-compare' : ''}`}>
      <Journey {...props} kind="before" hidden={view !== 'before'} />
      <Journey {...props} kind="after" shared={view === 'compare'} hidden={view === 'before'} />
    </div>
  );
}

function Journey({ kind, shared = false, hidden, sim, register, phase, limit, paused, reduced, onGo }: Props & { kind: StreetKind; shared?: boolean; hidden: boolean }) {
  const { name, steps } = JOURNEYS[kind];
  const list = useRef<HTMLOListElement>(null);
  /** last step the line has arrived at; a step lights up only then */
  const [reached, setReached] = useState(0);
  const current = steps.findIndex(({ key }) => key === phase);
  const step = steps[current];
  const sentence = step && ((limit[kind] && step.limit) || step.text);

  /* drawn on the simulation's frames, so it waits whenever the water waits */
  useEffect(() => {
    const shown = [0, 0];
    let peak = 1;
    let last = performance.now();
    return register(() => {
      const now = performance.now();
      const ease = reduced ? 1 : 1 - Math.exp((kind === 'before' ? -5 : -3) * Math.min(0.1, (now - last) / 1000));
      last = now;
      peak = sim.phase === 'dry' ? 1 : Math.max(peak, sim.before.surfaceWater);
      const [first, second] = progress(sim, kind, peak);
      // one stream: the second line starts where the first has arrived, and runs dry before it
      shown[0] += ((shown[1] > 0.05 ? Math.max(first, shown[0]) : first) - shown[0]) * ease;
      shown[1] += ((shown[0] > 0.97 ? second : 0) - shown[1]) * ease;
      shown.forEach((p, i) => list.current?.style.setProperty(`--p${i + 1}`, (p > 0.995 ? 1 : p).toFixed(3)));
      setReached(shown[1] > 0.97 ? 2 : shown[0] > 0.97 ? 1 : 0);
    });
  }, [kind, reduced, register, sim]);

  return (
    <section className={`cmp-journey cmp-journey--${kind} ${paused ? 'is-paused' : ''}`} aria-label={`The journey of the water${shared ? '' : `: ${name}`}`} hidden={hidden}>
      <ol ref={list}>
        {steps.map(({ key, label, icon }, i) => (
          <li key={key} className={i === current && i <= reached ? 'is-on' : i < current ? 'is-done' : ''}>
            <button type="button" aria-current={i === current ? 'step' : undefined} onClick={() => onGo(key)}>
              <span className="cmp-journey__icon">
                <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">{icon}</svg>
              </span>
              {shared ? <span className="cmp-journey__label"><b>{SHARED[key].title}</b><small>{SHARED[key].text}</small></span> : label}
            </button>
          </li>
        ))}
      </ol>
      {/* all sentences share one place, so the page never moves when they change. Comparing, each street has its own below its drawing. */}
      {!shared && (
        <>
          <div className="cmp-journey__text" aria-hidden="true">
            {steps.flatMap(({ text, limit: full }) => (full ? [text, full] : [text])).map((text) => <p key={text} className={text === sentence ? 'is-on' : ''}>{text}</p>)}
          </div>
          <p className="sr-only" aria-live="polite">{sentence}</p>
        </>
      )}
    </section>
  );
}
