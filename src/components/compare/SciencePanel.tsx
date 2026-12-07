import type { RefObject } from 'react';
import type { RainLevel } from '../../rain';
import { ComparisonSummary } from './ComparisonSummary';
import { ASSUMPTIONS, COMPARISON_DISCLAIMER, TERMS } from './content';
import type { Phase } from './waterModel';

/** Side panel with everything that explains rather than shows. The streets keep running beside it. */
export function SciencePanel({ ref, level, phase }: { ref: RefObject<HTMLDialogElement | null>; level: RainLevel; phase: Phase }) {
  return (
    <dialog
      ref={ref}
      className="cmp-panel"
      aria-labelledby="cmp-panel-title"
      // Escape closes the panel only, not the page behind it
      onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <header>
        <h2 id="cmp-panel-title">Explore the science</h2>
        <button type="button" aria-label="Close" onClick={() => ref.current?.close()}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </header>
      <div className="cmp-panel__body" tabIndex={0} role="region" aria-labelledby="cmp-panel-title">
        <p className="cmp-panel__lead">Illustrative comparison, not a site-specific engineering simulation. This is a picture of how the processes work, not a forecast for a real street.</p>
        <section>
          <h3>Reading the water</h3>
          <ul className="cmp-legend" aria-label="Colours">
            <li><i className="runoff" /> Surface runoff</li>
            <li><i className="soil" /> Infiltration</li>
            <li><i className="root" /> Root uptake</li>
            <li><i className="vapour" /> Evapotranspiration</li>
            <li><i className="sewer" /> Sewer drainage</li>
          </ul>
          <ul className="cmp-key">
            <li><i className="runoff" /> Solid light blue: water flowing on the surface or in pipes</li>
            <li><i className="sink" /> Blue dots: water sinking into the ground</li>
            <li><i className="stored" /> Blue glow: water stored underground</li>
            <li><i className="root" /> Green lines: roots that can reach water</li>
            <li><i className="air" /> Pale rings: water returning to the air</li>
          </ul>
        </section>
        <ComparisonSummary level={level} phase={phase} />
        <section>
          <h3>Words</h3>
          <dl>{TERMS.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
        </section>
        <section>
          <h3>What this model assumes</h3>
          <ul className="cmp-panel__list">{ASSUMPTIONS.map((text) => <li key={text}>{text}</li>)}</ul>
          <p className="cmp-panel__note">{COMPARISON_DISCLAIMER}</p>
        </section>
      </div>
    </dialog>
  );
}
