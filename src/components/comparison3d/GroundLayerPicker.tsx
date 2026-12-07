import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LAYERS, type LayerId } from '../section/geometry';

const OPTIONS: { id: LayerId | null; label: string }[] = [{ id: null, label: 'All layers' }, ...LAYERS];

interface Props {
  value: LayerId | null;
  onChange: (value: LayerId | null) => void;
  disabled: boolean;
}

export function GroundLayerPicker({ value, onChange, disabled }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const expanded = open && !disabled;
  const current = OPTIONS.find(({ id }) => id === value)!;
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = OPTIONS.filter(({ label }) => terms.every((term) => label.toLowerCase().includes(term)));

  useLayoutEffect(() => {
    if (!expanded && document.activeElement === input.current) input.current?.select();
  }, [expanded, value]);

  function close() {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  function choose(next: LayerId | null) {
    onChange(next);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const next = event.key === 'ArrowDown'
          ? Math.min(activeIndex + 1, matches.length - 1)
          : activeIndex < 0 ? matches.length - 1 : Math.max(activeIndex - 1, 0);
        setOpen(true);
        setActiveIndex(next);
        break;
      }
      case 'Enter': {
        event.preventDefault();
        if (!expanded) {
          setOpen(true);
          break;
        }
        const match = matches[activeIndex < 0 && !query.trim() ? matches.indexOf(current) : Math.max(0, activeIndex)];
        if (match) choose(match.id);
        break;
      }
      case 'Escape':
        if (expanded) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
        break;
    }
  }

  return (
    <div className="ground-picker">
      <label htmlFor={id}>Ground layer</label>
      <div className="ground-picker__field">
        <input
          id={id}
          ref={input}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && matches[activeIndex] ? `${listId}-${activeIndex}` : undefined}
          autoComplete="off"
          enterKeyHint="done"
          spellCheck={false}
          disabled={disabled}
          placeholder="Search layers"
          value={expanded ? query : current.label}
          onFocus={(event) => event.currentTarget.select()}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onBlur={close}
          onKeyDown={handleKeyDown}
        />
        <svg className="ground-picker__chevron" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="ground-picker__results" hidden={!expanded}>
          <ul role="listbox" id={listId} aria-label="Ground layers">
            {matches.map(({ id: layer, label }, index) => (
              <li key={layer ?? 'all'} id={`${listId}-${index}`} role="option" aria-selected={layer === value}
                className={index === activeIndex ? 'is-active' : undefined}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(layer)}>
                {label}
              </li>
            ))}
          </ul>
          {matches.length === 0 && <div className="ground-picker__empty" role="status">No matching layers</div>}
        </div>
      </div>
    </div>
  );
}
