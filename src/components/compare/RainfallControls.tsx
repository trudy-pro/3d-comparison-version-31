import type { RainLevel } from '../../rain';
import { RainfallSelector } from './RainfallSelector';

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const DROP = 'M12 3.5c3.6 4.4 6 7.6 6 10.6a6 6 0 0 1-12 0c0-3 2.4-6.2 6-10.6Z';

/** One control panel for both streets. */
export function RainfallControls({ raining, paused, idle, level, following, reduced, onPlay, onPause, onReset, onLevel, onFollow, onNext, onEndFollow, onScience }: {
  raining: boolean;
  paused: boolean;
  /** nothing is moving yet, so there is nothing to pause or reset */
  idle: boolean;
  level: RainLevel;
  following: boolean;
  reduced: boolean;
  onPlay: () => void;
  onPause: () => void;
  onReset: () => void;
  onLevel: (level: RainLevel) => void;
  onFollow: () => void;
  onNext: () => void;
  onEndFollow: () => void;
  onScience: () => void;
}) {
  return (
    <div className="cmp-controls" role="group" aria-label="Controls for both streets">
      <div className="cmp-controls__play">
        <button type="button" className="sx-btn cmp-play" aria-disabled={raining && !paused} onClick={onPlay}>
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M5 3.5v17L20.5 12z" fill="currentColor" /></svg> Play
        </button>
        {!reduced && (
          <button type="button" className="sx-btn" aria-pressed={paused} aria-disabled={idle && !paused} onClick={() => (!idle || paused) && onPause()}>
            <Icon d="M8 5v14M16 5v14" /> Pause
          </button>
        )}
        <button type="button" className="sx-btn" aria-disabled={idle} onClick={() => !idle && onReset()}><Icon d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" /> Reset</button>
        {following ? (
          <>
            <button type="button" className="sx-btn" onClick={onNext}>Next step <Icon d="M10 6l6 6-6 6" /></button>
            <button type="button" className="sx-btn" onClick={onEndFollow}>End</button>
          </>
        ) : (
          <button type="button" className="sx-btn" onClick={onFollow}><Icon d={DROP} /> Follow the water</button>
        )}
      </div>
      <div className="cmp-controls__rain">
        <span aria-hidden="true">Choose rainfall</span>
        <RainfallSelector value={level} onSelect={onLevel} />
      </div>
      <button type="button" className="sx-btn cmp-science" aria-haspopup="dialog" onClick={onScience}>
        <Icon d="M9.5 3.5h5M10.5 3.5v6L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9.5v-6M7.8 14.5h8.4" /> Explore science
      </button>
    </div>
  );
}
