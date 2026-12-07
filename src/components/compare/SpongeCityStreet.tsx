import { AboveGround, PlantedDepression, SpongeEdge, StreetDefs, StreetSurface } from '../section/StreetLayers';
import { DeepGround, Drainage, Foundation, RootZone, Substrate } from '../section/UndergroundLayers';
import { StreetPanel, type StreetProps } from './StreetPanel';

const ID = 'cmp-after';

/** After: the existing sponge-city section, drawn from the same layers as the street section page. */
export function SpongeCityStreet(props: StreetProps) {
  return (
    <StreetPanel
      {...props}
      kind="after"
      badge="After"
      title="Sponge-city street"
      label="Street section after: the same building and road with a planted depression, a street tree, permeable paving, tree substrate, roots, and the same drain and sewer"
    >
      <StreetDefs id={ID} />
      <DeepGround id={ID} />
      <Foundation id={ID} />
      <Drainage />
      <Substrate id={ID} />
      <RootZone id={ID} />
      <PlantedDepression id={ID} />
      <StreetSurface id={ID}><SpongeEdge id={ID} /></StreetSurface>
      <AboveGround id={ID} dim={false} />
    </StreetPanel>
  );
}
