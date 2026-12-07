import { EXPLAIN, type Annotation, type AnnotationId } from './content';
import { SCENE } from './scene';

/** A label on the drawing that can be selected for a short explanation. */
export function InteractiveAnnotation({ at, emerging, selected, hidden, onSelect }: {
  at: Annotation;
  /** appearing right now: dot, line, text */
  emerging: boolean;
  selected: boolean;
  hidden: boolean;
  onSelect: (id: AnnotationId | null) => void;
}) {
  return (
    <button
      type="button"
      className={`cmp-note ${at.side === 'left' ? 'cmp-note--left' : ''} ${at.tone ? `cmp-note--${at.tone}` : ''} ${at.to ? 'has-line' : ''} ${emerging ? 'is-emerging' : ''}`}
      style={{ left: `${((at.x - SCENE.x) / SCENE.w) * 100}%`, top: `${(at.y / SCENE.h) * 100}%` }}
      aria-pressed={selected}
      hidden={hidden}
      onClick={() => onSelect(selected ? null : at.id)}
    >
      <i aria-hidden="true" />
      <span>{at.label ?? EXPLAIN[at.id].name}</span>
    </button>
  );
}
