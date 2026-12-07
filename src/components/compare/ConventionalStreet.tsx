import { FOUNDATION_BOTTOM, STREET, aggregate } from '../section/geometry';
import { AboveGround, StreetDefs, StreetSurface } from '../section/StreetLayers';
import { DeepGround, Drainage, Foundation } from '../section/UndergroundLayers';
import { StreetPanel, type StreetProps } from './StreetPanel';
import { conventionalY } from './waterModel';

const ID = 'cmp-before';
const STONES = aggregate(1000, conventionalY);
const soilTop = () => FOUNDATION_BOTTOM;

/** Before: the same street, sealed from wall to wall, with the same drain and sewer. */
export function ConventionalStreet(props: StreetProps) {
  return (
    <StreetPanel
      {...props}
      kind="before"
      badge="Before"
      title="Conventional street"
      label="Street section before: building, concrete pavement, sealed asphalt, compacted foundation and soil, a street drain and a sewer"
    >
      <StreetDefs id={ID} />
      <DeepGround id={ID} top={soilTop} seepage={false} />
      <Foundation id={ID} x1={1000} ground={conventionalY} stones={STONES} />
      <Drainage />
      <StreetSurface id={ID}>
        {/* the far pavement is concrete too */}
        <rect x={STREET.x1 - 4} y="167" width="7" height="16" rx="1" fill="#6b7489" />
        <rect x={STREET.x1 + 3} y="170" width={997 - STREET.x1} height="6" fill={`url(#${ID}-slabs)`} />
        <rect x={STREET.x1 + 3} y="176" width={997 - STREET.x1} height="3" fill="#2a2e35" />
      </StreetSurface>
      <AboveGround id={ID} dim={false} tree={false} />
    </StreetPanel>
  );
}
