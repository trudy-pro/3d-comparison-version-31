import { INLET_X, type LayerId } from '../section/geometry';
import type { Phase, StreetKind } from './waterModel';

export const COMPARISON_DISCLAIMER =
  'Conceptual visualization of conventional and sponge-city rainwater movement. Underground geometry, water pathways and behaviour are simplified and are not site-specific engineering predictions.';

export type AnnotationId = 'runoff' | 'retention' | 'asphalt' | 'drain' | 'sewer' | 'soil' | 'planted' | 'paving' | 'substrate' | 'roots' | 'overflow' | 'air';

/** elements that exist in both streets, whether or not they are labelled there */
export const IN_BOTH: AnnotationId[] = ['runoff', 'asphalt', 'drain', 'sewer', 'soil'];

/** which part of the drawing is emphasised when a label is selected */
export const FOCUS: Record<AnnotationId, LayerId | 'infra' | null> = {
  runoff: 'surface',
  retention: 'substrate',
  asphalt: 'surface',
  drain: 'infra',
  sewer: 'infra',
  soil: 'deep',
  planted: 'planted',
  paving: 'surface',
  substrate: 'substrate',
  roots: 'rootzone',
  overflow: 'infra',
  air: null,
};

export const EXPLAIN: Record<AnnotationId, { name: string; text: string; before?: string }> = {
  runoff: {
    name: 'Surface runoff',
    text: 'Rain that cannot soak in runs along the sealed surface. Here most of it is led into the planted depression.',
    before: 'Rain that cannot soak in runs along the sealed surface. Here it all heads for the drain.',
  },
  retention: {
    name: 'Water retention',
    text: 'Pores between the stones hold water for a while, so it spreads, seeps or reaches roots instead of leaving at once.',
    before: 'Almost nothing is retained here. The water leaves with the sewer.',
  },
  asphalt: { name: 'Sealed asphalt', text: 'Prevents most rainwater from entering the soil, directing it towards drains.' },
  drain: { name: 'Stormwater drain', text: 'Collects surface runoff and directs it into the drainage system.' },
  sewer: { name: 'Existing sewer', text: 'The same pipe as before. It receives less direct runoff, plus any overflow when storage is full.', before: 'Collects the runoff from the drain and carries it away from the street.' },
  soil: {
    name: 'Deeper soil',
    text: 'Where conditions permit, some water seeps further down. How much is uncertain and varies by site.',
    before: 'Compacted and covered, so it receives relatively little direct rainwater.',
  },
  planted: { name: 'Planted depression', text: 'Temporarily collects rainwater and allows it to infiltrate.', before: 'There is no planted depression here. Water keeps running to the drain.' },
  paving: { name: 'Permeable paving', text: 'Allows water to pass through the surface into underlying layers.', before: 'The pavement here is sealed concrete, so water runs off it.' },
  substrate: { name: 'Tree substrate', text: 'Provides underground space for temporary water storage and root development.', before: 'There is no storage layer here, only compacted road foundation.' },
  roots: { name: 'Root uptake', text: 'Allows vegetation to use water stored in the soil.', before: 'There are no trees or roots here to use the water.' },
  overflow: { name: 'Overflow', text: 'Provides an additional drainage pathway when water-storage capacity is exceeded.', before: 'There is no storage to overflow. When the drain is overloaded, water stands on the street.' },
  air: { name: 'Evapotranspiration', text: 'Over hours to days, water returns to the air from the damp soil and through the leaves.', before: 'Without plants or damp soil, little water returns to the air once the surface is dry.' },
};

/** label positions in drawing units; `to` is the point on the drawing a leader line runs to */
export interface Annotation { id: AnnotationId; x: number; y: number; side?: 'left'; to?: [number, number]; label?: string; tone?: 'soil' | 'root' }
export const ANNOTATIONS: Record<StreetKind, Annotation[]> = {
  before: [
    { id: 'asphalt', x: 380, y: 136, to: [380, 174] },
    { id: 'drain', x: INLET_X, y: 136, to: [INLET_X, 177] },
    { id: 'sewer', x: 470, y: 318 },
    { id: 'soil', x: 180, y: 282, label: 'Limited infiltration', tone: 'soil' },
  ],
  after: [
    { id: 'runoff', x: 330, y: 136, to: [330, 172] },
    { id: 'planted', x: 644, y: 108, side: 'left', to: [644, 184] },
    { id: 'air', x: 770, y: 34 },
    { id: 'paving', x: 972, y: 136, side: 'left', to: [972, 177] },
    { id: 'overflow', x: 566, y: 212, side: 'left', to: [582, 212] },
    { id: 'sewer', x: 452, y: 318, side: 'left', label: 'Reduced direct sewer inflow' },
    { id: 'substrate', x: 838, y: 250 },
    { id: 'roots', x: 640, y: 324, to: [662, 280] },
    { id: 'retention', x: 806, y: 324, to: [806, 290], tone: 'root' },
    { id: 'soil', x: 640, y: 358 },
  ],
};

export const VERDICT: Record<StreetKind, Record<Phase, string>> = {
  before: {
    dry: 'A sealed street, before the rain.',
    rain: 'Rainwater is drained away.',
    draining: 'The last surface water runs to the drain.',
    later: 'The street is dry. Little water stayed in the ground.',
  },
  after: {
    dry: 'A planted street, before the rain.',
    rain: 'Rainwater is captured and stored.',
    draining: 'Water keeps soaking in and spreading underground.',
    later: 'Stored water is still there for roots, and slowly returns to the air.',
  },
};
/** what heavy rain changes once each street reaches its limit */
export const AT_LIMIT: Record<StreetKind, string> = {
  before: 'The drain is overloaded. Water stands on the street.',
  after: 'Storage is nearly full. Excess water overflows to the drain.',
};

/* ------------------------------------------------------------------ explore the science */

export const TERMS: [string, string][] = [
  ['Surface runoff', 'Rain that cannot soak in and flows along the surface.'],
  ['Infiltration', 'Water sinking from the surface into the soil.'],
  ['Retention', 'Water held for a while in the pores of the tree substrate, a mix of stones and soil.'],
  ['Saturation', 'The pores are full, so the ground can take in little more water.'],
  ['Root uptake', 'Plants drawing water from the soil through their roots.'],
  ['Evapotranspiration', 'Water returning to the air from damp soil and through leaves. It uses heat, which can cool the air nearby.'],
];

export const ASSUMPTIONS = [
  'Both streets receive exactly the same raindrops, at the same place and moment.',
  'Time is compressed. Draining takes minutes to hours, while root uptake and evapotranspiration take hours to days.',
  'Rain, flow and storage values are chosen to make the processes visible. They are not measurements.',
  'The conventional street is an illustrative baseline, not a record of how Therwilerstrasse looked.',
  'A sponge-city street eases the load on the drain. It cannot prevent all flooding, and its effect depends on the rain, soil, planting and upkeep.',
];

/* ------------------------------------------------------------------ qualitative comparison */

/** [strength of the marker 0..3, wording] */
type Cell = [0 | 1 | 2 | 3, string];
export interface Row {
  name: string;
  /** during rain, by intensity: light, moderate, heavy */
  rain: Record<StreetKind, [Cell, Cell, Cell]>;
  later: Record<StreetKind, Cell>;
}
export const ROWS: Row[] = [
  {
    name: 'Surface runoff',
    rain: { before: [[2, 'Present'], [3, 'High'], [3, 'Very high']], after: [[1, 'Low'], [1, 'Reduced'], [2, 'Increased']] },
    later: { before: [0, 'Drained away'], after: [0, 'Soaked in'] },
  },
  {
    name: 'Soil infiltration',
    rain: { before: [[1, 'Limited'], [1, 'Limited'], [1, 'Limited']], after: [[2, 'Present'], [3, 'Increased'], [2, 'High, then slows']] },
    later: { before: [0, 'Limited'], after: [1, 'Continues slowly'] },
  },
  {
    name: 'Water retention',
    rain: { before: [[0, 'Not present'], [0, 'Not present'], [0, 'Not present']], after: [[1, 'Low'], [2, 'Increased'], [3, 'Near its limit']] },
    later: { before: [0, 'Not present'], after: [2, 'Water remains'] },
  },
  {
    name: 'Root uptake',
    rain: { before: [[0, 'Not present'], [0, 'Not present'], [0, 'Not present']], after: [[1, 'Slow'], [1, 'Slow'], [1, 'Slow']] },
    later: { before: [0, 'Not present'], after: [2, 'Increased'] },
  },
  {
    name: 'Sewer inflow',
    rain: { before: [[2, 'Present'], [3, 'High'], [3, 'At capacity']], after: [[1, 'Low'], [1, 'Reduced'], [2, 'Rises with overflow']] },
    later: { before: [0, 'Ends quickly'], after: [0, 'Low'] },
  },
  {
    name: 'Evapotranspiration',
    rain: { before: [[0, 'Limited'], [0, 'Limited'], [0, 'Limited']], after: [[1, 'Low'], [1, 'Low'], [1, 'Low']] },
    later: { before: [0, 'Limited'], after: [2, 'Increased'] },
  },
  {
    name: 'Potential surface flooding',
    rain: { before: [[0, 'Low'], [1, 'Possible'], [3, 'High']], after: [[0, 'Low'], [0, 'Low'], [1, 'Reduced, still possible']] },
    later: { before: [0, 'Recedes'], after: [0, 'Recedes'] },
  },
];
