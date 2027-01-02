/**
 * Every function of the program by the words people look for it with (cost directive, section 75): the Find dialog lists
 * these, and the test holds them against the dialogs and sections there are.
 */
import type { UiState } from './editor';

type Modal = UiState['modal'];

export interface Place {
  label: string;
  /** other words for it */
  words: string;
  to: { modal: NonNullable<Modal> } | { section: string } | { tab: 'props' | 'levels' | 'spaces' | 'qty' | 'checks' } | { view: '2d' | '3d' | 'split' };
}
export const PLACES: readonly Place[] = [
  { label: 'Project at a glance', words: 'dashboard overview summary status home', to: { modal: 'dashboard' } },
  { label: 'Projects', words: 'open list saved designs', to: { modal: 'projects' } },
  { label: 'Sample designs', words: 'examples templates', to: { modal: 'samples' } },
  { label: 'Design wizard', words: 'new home generator create bedrooms', to: { modal: 'wizard' } },
  { label: 'Change this home', words: 'edit add bedroom bathroom bigger smaller', to: { modal: 'change' } },
  { label: 'Steps from idea to plans', words: 'guide setup start workflow', to: { modal: 'steps' } },
  { label: 'What do I need to finish?', words: 'readiness permit approval status complete missing', to: { modal: 'readiness' } },
  { label: 'Optimize design', words: 'optimize cheaper better plan alternatives generate', to: { modal: 'optimize' } },
  { label: 'Compare two versions', words: 'revision history difference snapshot restore', to: { modal: 'versions' } },
  { label: 'How the floor is used', words: 'space efficiency furniture storage circulation', to: { modal: 'space' } },
  { label: 'Larger showers', words: 'shower bathroom size', to: { modal: 'showers' } },
  { label: 'Storage container or secure room', words: 'safe storm shelter shed', to: { modal: 'storage-unit' } },
  { label: 'Courtyard sizes', words: 'patio yard middle', to: { modal: 'courtyard' } },
  { label: 'Ways to join the upper floor', words: 'stairs storey second floor', to: { modal: 'floors' } },
  { label: 'Compare foundations', words: 'piers slab footing cost', to: { modal: 'foundations' } },
  { label: 'Compare roofs', words: 'factory steel roof coating metal membrane', to: { modal: 'roofs' } },
  { label: 'Lot and site plan', words: 'property setback survey boundary', to: { modal: 'property' } },
  { label: 'Where the money goes', words: 'cost explorer breakdown estimate category', to: { modal: 'explorer' } },
  { label: 'Prices, budget, offers and payments', words: 'rates allowances quotes bids budget estimate cost ledger orders invoices lifecycle', to: { modal: 'allowances' } },
  { label: 'Order of the work and time', words: 'schedule gantt weeks tasks duration', to: { modal: 'schedule' } },
  { label: 'Build plans (PDF)', words: 'drawings report print package contractor engineer', to: { modal: 'build-plans' } },
  { label: 'Render pictures', words: 'image photo picture', to: { modal: 'render' } },
  { label: 'Files for other programs', words: 'export cad dxf gltf obj download', to: { modal: 'export' } },
  { label: 'Product search', words: 'store buy catalog materials suppliers', to: { modal: 'product-search' } },
  { label: 'Server, suppliers and catalog', words: 'account login sync', to: { modal: 'server' } },
  { label: 'Data sources and integrations', words: 'api keys connection', to: { modal: 'data-sources' } },
  { label: 'How materials are counted', words: 'takeoff waste settings', to: { modal: 'takeoff-settings' } },
  { label: 'Keyboard shortcuts and help', words: 'keys help manual', to: { modal: 'help' } },
  { label: 'About and attribution', words: 'version licence changelog', to: { modal: 'about' } },
  { label: 'Building site', words: 'site soil wind flood frost snow location address climate', to: { section: 'site-conditions' } },
  { label: 'Foundation and floors', words: 'piers slab subfloor', to: { section: 'foundation' } },
  { label: 'Structure: reinforcement and welding', words: 'steel beams posts frames engineer openings', to: { section: 'structure' } },
  { label: 'Where services pass the steel', words: 'penetrations holes sleeves crossings', to: { section: 'crossings' } },
  { label: 'Insulation', words: 'foam r-value vapor walls condensation humidity', to: { section: 'insulation' } },
  { label: 'Roofing and drainage', words: 'roof gutters rain slope', to: { section: 'roofing' } },
  { label: 'Weatherproofing', words: 'flashing sealing waterproof leaks', to: { section: 'weatherproofing' } },
  { label: 'Electricity, water and solar', words: 'systems load panel battery generator network power', to: { section: 'systems' } },
  { label: 'Heating and cooling in a year', words: 'energy hvac bill electricity use', to: { section: 'energy-use' } },
  { label: 'Calculations of the trades', words: 'manual j load plumber electrician', to: { section: 'trade-records' } },
  { label: 'Kinds of container', words: 'used one-trip buy delivery', to: { section: 'container-supply' } },
  { label: 'Contractors', words: 'trades quotes subcontractor', to: { section: 'contractors' } },
  { label: 'Labor and equipment rates', words: 'hourly wage crane welder', to: { section: 'rates' } },
  { label: 'Construction estimate', words: 'cost total price', to: { section: 'cost-dashboard' } },
  { label: 'Try changes and compare alternatives', words: 'trial what if keep version', to: { section: 'alternatives' } },
  { label: 'Construction checklist', words: 'tasks inspections to do', to: { section: 'construction-checklist' } },
  { label: 'Construction inspector', words: 'layers framing pipes wires see-through heatmap colors', to: { section: 'construction-inspector' } },
  { label: 'Check and correct', words: 'problems issues errors conflicts fix auto-correct', to: { tab: 'checks' } },
  { label: 'Materials and quantities', words: 'takeoff bill shopping list', to: { tab: 'qty' } },
  { label: 'Rooms and spaces', words: 'areas names square feet', to: { tab: 'spaces' } },
  { label: 'Floors of the building', words: 'levels storey height', to: { tab: 'levels' } },
  { label: '2D plan', words: 'floor plan drawing', to: { view: '2d' } },
  { label: '3D view and walkthrough', words: 'walk sun model', to: { view: '3d' } },
  { label: '2D and 3D side by side', words: 'split', to: { view: 'split' } },
];
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Every word of the question has to begin a word of the entry; its name counts for more than its other words. */
export function findIn<T extends { label: string; words: string }>(list: readonly T[], ask: string): T[] {
  const q = plain(ask).split(/[^a-z0-9]+/).filter(Boolean);
  if (!q.length) return [...list];
  const begins = (s: string) => { const ws = plain(s).split(/[^a-z0-9]+/); return (x: string) => ws.some((w) => w.startsWith(x)); };
  return list.flatMap((x, i) => {
    const [name, other] = [begins(x.label), begins(x.words)];
    if (!q.every((w) => name(w) || other(w))) return [];
    return [{ x, i, n: q.filter(name).length }];
  }).sort((a, b) => b.n - a.n || a.i - b.i).map((r) => r.x);
}
