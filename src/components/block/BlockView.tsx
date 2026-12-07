import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { LAYERS, type LayerId } from '../section/geometry';
import { ThemeToggle } from '../ThemeToggle';
import { DEPTH_EXAGGERATION } from './blockGeometry';
import type { BlockViewMode, CameraCommand } from './BlockScene';
import { FLOW_STEPS } from './content';
import './block.css';

const BlockScene = lazy(() => import('./BlockScene'));
const REDUCED = '(prefers-reduced-motion: reduce)';
const CAMERA_KEYS: Partial<Record<string, CameraCommand>> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'near', '=': 'near', '-': 'far', Home: 'reset',
};

const ICONS = {
  layers: <><path d="m3 9 9-5 9 5-9 5z" /><path d="m3 13 9 5 9-5M3 17l9 5 9-5" /></>,
  drop: <path d="M12 3.5c3.6 4.4 6 7.6 6 10.6a6 6 0 0 1-12 0c0-3 2.4-6.2 6-10.6Z" />,
  reset: <path d="M3.5 11a8.5 8.5 0 1 1 2.2 6.8M3.5 5v6h6" />,
  tag: <><path d="M3.5 5.5v6.2l8.4 8.4a1.4 1.4 0 0 0 2 0l6.2-6.2a1.4 1.4 0 0 0 0-2l-8.4-8.4H5.5a2 2 0 0 0-2 2Z" /><circle cx="8" cy="8" r="1" /></>,
};
function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? <p className="beneath__unavailable" role="status">3D is unavailable in this browser. Pick a layer to read about it.</p>
      : this.props.children;
  }
}

/** Underground page: the street's layers as 3D volumes, either as a solid block or see-through with its water paths. */
export function BlockView() {
  const [view, setView] = useState<BlockViewMode>('layers');
  const [focus, setFocus] = useState<LayerId | null>(null);
  const [stepId, setStepId] = useState<string | null>(null);
  const [apart, setApart] = useState(false);
  const [drops, setDrops] = useState(false);
  const [tags, setTags] = useState(true);
  const [reduced, setReduced] = useState(() => matchMedia(REDUCED).matches);
  const labels = useRef<HTMLDivElement>(null);
  const paths = useRef<SVGSVGElement>(null);
  const panel = useRef<HTMLElement>(null);
  const command = useRef<((command: CameraCommand) => void) | null>(null);
  const flows = view === 'flows';
  const layer = LAYERS.find(({ id }) => id === focus);
  const step = FLOW_STEPS.find(({ id }) => id === stepId);

  useEffect(() => {
    const query = matchMedia(REDUCED);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const clear = () => {
    setFocus(null);
    setStepId(null);
  };
  const show = (next: BlockViewMode) => {
    if (next === view) return;
    setView(next);
    clear();
    // drops are a cloud over the block; in the flows view the drawn paths carry the story
    if (next === 'flows') setDrops(false);
  };
  const pickLayer = (id: LayerId) => setFocus(focus === id ? null : id);
  const pickStep = (id: string) => {
    const next = FLOW_STEPS.find((s) => s.id === id && id !== stepId);
    setStepId(next?.id ?? null);
    setFocus(next?.layer ?? null);
  };
  const state = (on: boolean, any: boolean) => (on ? 'is-on' : any ? 'is-dim' : '');

  return (
    <main className={`beneath ug ${flows ? 'is-flows' : ''} ${tags ? '' : 'is-untagged'}`} aria-labelledby="ug-title" onKeyDown={(event) => {
      if (event.key === 'Escape') clear();
    }}>
      <div className="beneath__top">
        <div className="beneath__brand">
          <span><Icon name="drop" /></span>
          <span className="beneath__brand-t"><b>Urban Climate Lab</b><span>Basel · Beneath the Surface</span></span>
        </div>
        <div className="dark-cutaway-actions">
          <a className="beneath__comparison-link" href="#compare-2d" aria-label="Compare in 2D"><span>Compare in </span>2D</a>
          <a className="beneath__comparison-link" href="#compare-3d" aria-label="Compare in 3D"><span>Compare in </span>3D</a>
          <ThemeToggle />
        </div>
      </div>

      <header className="ug__card ug__head">
        <p className="ug__eyebrow">Underground · Therwilerstrasse</p>
        <h1 id="ug-title">{flows ? 'Where the rain goes' : 'The layers beneath the street'}</h1>
        <p id="ug-about">
          {flows
            ? 'Conceptual paths, not measured flows. Pick a step to follow it through the ground.'
            : `Stylised block cut under the real street, not a survey. Depth exaggerated ×${DEPTH_EXAGGERATION}. Drag to orbit, scroll to zoom.`}
        </p>
      </header>

      <div className="beneath__stage" tabIndex={0} role="region" aria-label="Interactive 3D street block" aria-describedby="ug-about ug-keys"
        onKeyDown={(event) => {
          const action = CAMERA_KEYS[event.key];
          if (!action) return;
          event.preventDefault();
          command.current?.(action);
        }}>
        <SceneBoundary>
          <Suspense fallback={<p className="beneath__unavailable" role="status">Loading the 3D block…</p>}>
            <BlockScene view={view} focus={focus} apart={apart} drops={drops} reduced={reduced} labels={labels} flows={paths} panel={panel} command={command} />
          </Suspense>
        </SceneBoundary>
      </div>
      <p id="ug-keys" className="beneath__sr">Use the arrow keys to rotate, plus and minus to zoom, and Home to reset.</p>

      <div className="ug__labels" ref={labels} inert={flows || !tags}>
        <svg aria-hidden="true">
          {LAYERS.map(({ id }) => <g key={id} data-layer={id} className={state(focus === id, !!focus)}><line /><circle r="3" /></g>)}
        </svg>
        {LAYERS.map(({ id, label }) => (
          <button key={id} type="button" data-layer={id} aria-pressed={focus === id} className={`ug__tag ${state(focus === id, !!focus)}`} onClick={() => pickLayer(id)}>
            <i className={`ug__swatch ug__swatch--${id}`} />{label}
          </button>
        ))}
      </div>
      <svg className="ug__flows" ref={paths} aria-hidden="true">
        {FLOW_STEPS.map((s, i) => (
          <g key={s.id} data-flow={s.id} className={`${s.dashed ? 'is-dashed' : ''} ${state(stepId === s.id, !!stepId)}`} style={{ color: s.color }}>
            <path className="ug__flow-glow" />
            <path className="ug__flow-line" />
            <g className="ug__badge" onClick={() => pickStep(s.id)}><circle r="10" /><text textAnchor="middle" dy="4">{i + 1}</text></g>
          </g>
        ))}
      </svg>

      <aside className="ug__card ug__panel" ref={panel} aria-label="Explore the block">
        <div className="ug__segmented ug__views" role="group" aria-label="Underground view">
          <button type="button" aria-pressed={!flows} onClick={() => show('layers')}>Layers</button>
          <button type="button" aria-pressed={flows} onClick={() => show('flows')}>Water flows</button>
        </div>
        <ol className="ug__list" aria-label={flows ? 'Water paths' : 'Underground layers'}>
          {flows
            ? FLOW_STEPS.map((s, i) => (
              <li key={s.id}><button type="button" aria-pressed={stepId === s.id} onClick={() => pickStep(s.id)}>
                <b className="ug__n" style={{ background: s.color }}>{i + 1}</b>{s.label}
              </button></li>
            ))
            : LAYERS.map(({ id, label }) => (
              <li key={id}><button type="button" aria-pressed={focus === id} onClick={() => pickLayer(id)}>
                <i className={`ug__swatch ug__swatch--${id}`} />{label}
              </button></li>
            ))}
        </ol>
        <p className="ug__text" aria-live="polite">
          {flows
            ? step
              ? <><strong>{step.label}.</strong> {step.text}</>
              : 'Rain on a sponge-city street takes several paths at once. Most of it is kept near the tree; some still reaches the sewer.'
            : layer
              ? <><strong>{layer.label}.</strong> {layer.text}</>
              : drops
                ? 'Pick a layer to see it on its own. Blue drops show rain running off the street into the planted strip, being held in the tree substrate, and a little seeping deeper.'
                : 'Pick a layer to see it on its own.'}
        </p>
      </aside>

      <footer className="beneath__footer">
        <div className="beneath__controls" role="group" aria-label="3D view controls">
          <button type="button" className="beneath__primary" aria-pressed={apart} onClick={() => setApart(!apart)}>
            <Icon name="layers" /> {apart ? 'Reassemble Layers' : 'Explode Layers'}
          </button>
          <button type="button" className="beneath__water" aria-pressed={drops} onClick={() => setDrops(!drops)}>
            <Icon name="drop" /> {drops ? 'Stop inflow' : 'Stimulate water'}
          </button>
          <button type="button" onClick={() => {
            setApart(false);
            clear();
            command.current?.('reset');
          }}><Icon name="reset" /> Reset View</button>
          <button type="button" aria-pressed={tags} disabled={flows} onClick={() => setTags(!tags)}>
            <Icon name="tag" /> Layer Labels <span className="beneath__toggle" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </main>
  );
}
