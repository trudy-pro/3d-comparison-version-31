import type { ReactNode } from 'react';
import { ANNOTATIONS, EXPLAIN, FOCUS, IN_BOTH, type AnnotationId } from './content';
import type { Notes } from './annotationDirector';
import { InteractiveAnnotation } from './InteractiveAnnotation';
import { SCENE } from './scene';
import { WaterFlowAnimation, type Draw } from './WaterFlowAnimation';
import { FOLLOW, type ComparisonSim, type StreetKind } from './waterModel';

export interface StreetProps {
  sim: ComparisonSim;
  register: (draw: Draw) => () => void;
  selected: AnnotationId | null;
  onSelect: (id: AnnotationId | null) => void;
  /** what is happening right now, in one sentence */
  status: string;
  /** step of the followed drop, -1 when not following */
  step: number;
  hidden: boolean;
  /** which annotations the water has reached */
  notes: Notes;
  paused: boolean;
}

const MARK: Record<StreetKind, string> = {
  before: [7, 12, 17].map((y) => `M3 ${y}c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0`).join(''),
  after: 'M6.5 17.5C2.5 11 8 4.5 20 4.5 20.5 16 13.5 21 6.5 17.5ZM4 20.5c2-4.5 5.5-8 10-10.5',
};

/** Frame shared by both streets: heading, drawing, water, labels and one line of explanation. */
export function StreetPanel({ kind, badge, title, label, children, sim, register, selected, onSelect, status, step, hidden, notes, paused }: StreetProps & {
  kind: StreetKind;
  badge: string;
  title: string;
  label: string;
  children: ReactNode;
}) {
  const following = step >= 0;
  // a street without the selected element keeps its drawing as it is and explains the absence
  const focus = selected && !following && (IN_BOTH.includes(selected) || ANNOTATIONS[kind].some((at) => at.id === selected)) ? FOCUS[selected] : null;
  const info = selected && !following ? EXPLAIN[selected] : null;
  return (
    <section className={`cmp-street cmp-street--${kind}`} aria-label={title} hidden={hidden}>
      <header>
        <h2>{title}</h2>
        <span className="cmp-badge">{badge}</span>
      </header>
      <div className="cmp-stage">
        {following && <FollowCaption kind={kind} step={step} />}
        <div className={`cmp-scene ${paused ? 'is-paused' : ''}`}>
          <svg viewBox={`${SCENE.x} 0 ${SCENE.w} ${SCENE.h}`} className={`xsec ${focus ? `has-focus focus-${focus}` : ''}`} role="img" aria-label={label}>
            {children}
            <g className="cmp-leaders">
              {ANNOTATIONS[kind].map((at) => at.to && !following && notes[kind][at.id] && (
                <path key={at.id} className={notes[kind][at.id] === 'emerging' ? 'is-emerging' : undefined} pathLength="1" d={`M${at.x} ${at.y} L${at.to[0]} ${at.to[1]}`} />
              ))}
            </g>
          </svg>
          <WaterFlowAnimation sim={sim} kind={kind} register={register} />
          {ANNOTATIONS[kind].map((at) => notes[kind][at.id] && (
            <InteractiveAnnotation
              key={at.id}
              at={at}
              emerging={notes[kind][at.id] === 'emerging'}
              selected={selected === at.id}
              hidden={following}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <StreetStatus kind={kind} info={info} status={status} />
    </section>
  );
}

export function FollowCaption({ kind, step }: { kind: StreetKind; step: number }) {
  return (
    <div className="sx-caption cmp-caption" aria-live="polite">
      <div className="sx-steps" role="img" aria-label={`Step ${step + 1} of ${FOLLOW.length}`}>
        {FOLLOW.map((_, i) => <span key={i} className={i < step ? 'done' : i === step ? 'on' : ''} />)}
      </div>
      <p key={step}><b>{step + 1}</b> {FOLLOW[step][kind]}</p>
    </div>
  );
}

export function StreetStatus({ kind, info, status }: { kind: StreetKind; info: typeof EXPLAIN[AnnotationId] | null; status: string }) {
  return (
    <div className={`cmp-status ${info ? 'is-info' : ''}`}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={MARK[kind]} /></svg>
      <p aria-live="polite">{info ? <><b>{info.name}.</b> {(kind === 'before' && info.before) || info.text}</> : status}</p>
    </div>
  );
}
