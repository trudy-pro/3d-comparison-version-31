import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { CONVENTIONAL_LAYERS } from '../block/blockGeometry';
import type { View } from '../compare/StreetComparison';
import { ANNOTATIONS, EXPLAIN, type AnnotationId } from '../compare/content';
import { FollowCaption, StreetStatus, type StreetProps } from '../compare/StreetPanel';
import type { Phase, StreetKind } from '../compare/waterModel';
import { LAYERS, type LayerId } from '../section/geometry';
import type { ViewCommand } from './ComparisonScene';
import { GroundLayerPicker } from './GroundLayerPicker';
import './compare3d.css';

const ComparisonScene = lazy(() => import('./ComparisonScene'));
const NARROW = '(max-width: 620px)';
const STREETS = [['before', 'Conventional street'], ['after', 'Sponge-city street']] as const;
const CAMERA_KEYS: Partial<Record<string, ViewCommand>> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'near', '=': 'near', '-': 'far', Home: 'reset',
};

/** the explanation of what a conventional street has instead of a sponge-city layer */
const ABSENT: Partial<Record<LayerId, AnnotationId>> = { planted: 'planted', substrate: 'substrate', rootzone: 'roots' };

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <p className="compare3d-loading" role="status">3D is unavailable in this browser. Use the 2D comparison to see the water move.</p>
      : this.props.children;
  }
}

interface Props extends Pick<StreetProps, 'sim' | 'register' | 'selected' | 'onSelect' | 'step' | 'notes' | 'paused'> {
  reduced: boolean;
  phase: Phase;
  view: View;
  messages: Record<StreetKind, string>;
}

export function CompareStreets3D({ sim, register, reduced, phase, view, step, selected, onSelect, messages, notes, paused }: Props) {
  const command = useRef<((command: ViewCommand) => void) | null>(null);
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  const [layer, setLayer] = useState<LayerId | null>(null);
  const layerInfo = LAYERS.find(({ id }) => id === layer);
  const streets = STREETS.filter(([kind]) => view === 'compare' || view === kind);
  const following = step >= 0;

  useEffect(() => {
    const query = matchMedia(NARROW);
    const update = () => setNarrow(query.matches);
    query.addEventListener('change', update);
    update();
    return () => query.removeEventListener('change', update);
  }, []);

  function selectNote(id: AnnotationId) {
    setLayer(null);
    onSelect(selected === id ? null : id);
  }

  return (
    <section className={`compare3d is-${view}`} aria-label="3D street comparison" onKeyDown={(event) => {
      if (event.key !== 'Escape' || !layer || following) return;
      event.stopPropagation();
      setLayer(null);
    }}>
      <div className="compare3d-layer">
        <GroundLayerPicker value={layer} disabled={following} onChange={(next) => {
          if (next) onSelect(null);
          setLayer(next);
        }} />
        {layerInfo && !following && (view !== 'before' || CONVENTIONAL_LAYERS.includes(layerInfo.id)) && (
          <p aria-live="polite"><strong>{layerInfo.label}</strong> · {layerInfo.text}</p>
        )}
      </div>
      <div className={`compare3d-stage is-phase-${phase}`}>
        <div className="compare3d-titles">
          {streets.map(([kind, title]) => <h2 key={kind} className={`compare3d-title is-${kind}`}>{title}</h2>)}
        </div>
        <div className="compare3d-canvas" tabIndex={0} role="region" aria-label="Orbitable 3D street models" aria-describedby="compare3d-gestures"
          onKeyDown={(event) => {
            const action = CAMERA_KEYS[event.key];
            if (!action) return;
            event.preventDefault();
            command.current?.(action);
          }}>
          <SceneBoundary>
            <Suspense fallback={<p className="compare3d-loading" role="status">Loading the 3D streets…</p>}>
              <ComparisonScene sim={sim} register={register} selected={following ? null : selected} layer={following ? null : layer}
                reduced={reduced} view={view} stacked={narrow && view === 'compare'} command={command} />
            </Suspense>
          </SceneBoundary>
        </div>
      </div>
      <div className="compare3d-context">
        {streets.map(([kind, title]) => {
          const absent = kind === 'before' && layer ? ABSENT[layer] : undefined;
          const explained = selected ?? absent;
          const annotations = ANNOTATIONS[kind].filter(({ id }) => notes[kind][id]);
          return (
            <section key={kind} className={`cmp-street cmp-street--${kind}`} aria-label={`${title} explanation`}>
              <header><h2>{title}</h2></header>
              {following ? <FollowCaption kind={kind} step={step} /> : (
                <>
                  {annotations.length > 0 && (
                    <div className={`compare3d-parts ${paused ? 'is-paused' : ''}`} role="group" aria-label={`${title} features`}>
                      {annotations.map(({ id, label }) => (
                        <button key={id} type="button" className={notes[kind][id] === 'emerging' ? 'is-emerging' : ''}
                          aria-pressed={selected === id} onClick={() => selectNote(id)}>{label ?? EXPLAIN[id].name}</button>
                      ))}
                    </div>
                  )}
                  <StreetStatus kind={kind} info={explained ? EXPLAIN[explained] : null} status={messages[kind]} />
                </>
              )}
            </section>
          );
        })}
      </div>
      <div className="compare3d-camera">
        <p id="compare3d-gestures"><span>Drag to rotate · Scroll or pinch to zoom</span><span className="sr-only">. Use the arrow keys to rotate, plus and minus to zoom, and Home to reset.</span></p>
        <button type="button" className="sx-btn" onClick={() => command.current?.('reset')}>Reset view</button>
      </div>
    </section>
  );
}
