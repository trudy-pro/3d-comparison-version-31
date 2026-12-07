import { useId } from 'react';
import type { RainLevel } from '../../rain';
import './RainfallSelector.css';

/** One cloud for every level. Only the number, spacing and length of the drops change. */
const CLOUD = 'M9.5 18.5a5.5 5.5 0 0 1 .6-11 7 7 0 0 1 13.1 2.1 4.5 4.5 0 0 1-.7 8.9z';
const LEVELS: { level: RainLevel; label: string; length: number; drops: number[] }[] = [
  { level: 0, label: 'Light', length: 2.5, drops: [11.5, 20.5] },
  { level: 1, label: 'Moderate', length: 4.5, drops: [8.5, 13.5, 18.5, 23.5] },
  { level: 2, label: 'Heavy', length: 7, drops: [6.7, 9.9, 13.1, 16.3, 19.5, 22.7, 25.9] },
];

/** Three weather buttons, one choice. Native radios bring the arrow keys and screen reader support. */
export function RainfallSelector({ value, onSelect }: {
  value: RainLevel;
  /** also called when the current level is pressed again */
  onSelect: (level: RainLevel) => void;
}) {
  const name = useId();
  return (
    <fieldset className="cmp-rainfall">
      <legend className="sr-only">Rainfall intensity</legend>
      {LEVELS.map(({ level, label, length, drops }) => (
        <label
          key={level}
        >
          <input
            type="radio"
            name={name}
            aria-label={`${label} rain`}
            checked={value === level}
            onChange={() => onSelect(level)}
            onClick={() => value === level && onSelect(level)}
          />
          <svg viewBox="0 0 32 34" width="32" height="34" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={CLOUD} />
            {drops.map((x, i) => (
              <path
                key={x}
                d={`M${x} ${22 + (i % 2) * 2}l${-length * 0.2} ${length}`}
                style={{ animationDelay: `${-((i * 0.41) % 1.1)}s` }}
                className="cmp-raindrop"
              />
            ))}
          </svg>
          <span aria-hidden="true">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
