/**
 * Published average prices for the rest of a build (ADR 0023, extended 2026-12-23): services,
 * steel openings, foundation, delivery, kitchen, fees and connections. Same method as
 * MARKET_AVERAGES in the model: the middle of what published guides call typical, with the range,
 * what it includes and every source. They are here, not in the model, to keep the editor under its
 * size budget. A rate the owner enters is kept in the design's allowances under the same key.
 * `weak`: few sources, or sources that disagree by about 2x or more. Never supplier prices or quotes.
 */
import type { AllowanceUnit, MarketAverage, MarketSource } from '@contain3r/model/v4';
import { FINISH_AVERAGES } from './costing/finish-averages.js';

export const PLAN_RESEARCHED = '2026-12-23';
export type PlanGroup = 'outside' | 'inside' | 'electrical' | 'plumbing' | 'hvac' | 'kitchen' | 'steel' | 'base' | 'roof' | 'fees' | 'finish' | 'walls' | 'envelope' | 'shell' | 'during';
export const PLAN_GROUPS: Readonly<Record<PlanGroup, string>> = {
  outside: 'Doors and windows',
  inside: 'Interior doors',
  electrical: 'Electrical',
  plumbing: 'Plumbing and hot water',
  hvac: 'Heating, cooling and ventilation',
  kitchen: 'Kitchen and appliances',
  steel: 'Cutting and framing container steel',
  base: 'Foundation, delivery and crane',
  roof: 'Roof covering and gutters',
  fees: 'Engineering, permits and utility connections',
  finish: 'Interior finish',
  walls: 'Interior walls',
  envelope: 'Insulation',
  shell: 'Outside walls',
  during: 'While it is built',
};
export interface PlanAverage extends MarketAverage {
  label: string;
  unit: AllowanceUnit;
  group: PlanGroup;
  /** when it was looked up, where that is not PLAN_RESEARCHED */
  researched?: string;
}

const s = (title: string, url: string, date: string): MarketSource => ({ title, url: `https://${url}`, date });
const fixr = (page: string, date: string) => s('Fixr', `www.fixr.com/costs/${page}`, date);
const toh = (page: string, date: string) => s('This Old House', `www.thisoldhouse.com/${page}`, date);
const hw = (page: string) => s('Homewyse', `www.homewyse.com/services/cost_to_install_${page}.html`, '2026-05');
const lc = (page: string, date: string) => s('LatestCost', `latestcost.com/${page}/`, date);
const ic = (page: string, date: string) => s('Inch Calculator', `www.inchcalculator.com/${page}/`, date);
const ctb = (page: string) => s('Cost To Build A House', `costtobuildahouse.com/blog/articles/${page}`, '2026-10-14');
const tp = (page: string, date: string) => s('ThePricer', `www.thepricer.org/${page}/`, date);
const LAWN = s('LawnStarter', 'lawnstarter.com/blog/cost/patio-price', '2026-12-28');
const HAMMERIO = s('Hammerio', 'hammerio.com/blog/container-home-cost/', '2026-04-23');
const COMPASS = s('Container Compass', 'containercompass.com/case-studies/three-container-house/', 'no date stated');
const YES = s('Yes Containers', 'yescontainers.com/shipping-container-homes-living-myth-debunked/', '2025-05-27');
const CONEX_HOME = s('Conexwest', 'www.conexwest.com/blog/shipping-container-home-cost-vs-traditional-home-full-2026-price-breakdown', 'no date stated');
const BV_CONT = s('Bob Vila', 'www.bobvila.com/articles/container-home-cost', '2024-06-27');
const FIXR_BATH = fixr('bathroom-addition', '2026-01-22');
const TOH_BATH = toh('bathrooms/cost-to-add-a-bathroom', '2026-06-12');
const TOH_ELEC = toh('electrical/electrician-cost', '2026-06-05');
const LC_UTIL = lc('cost-connecting-utilities-build', '2026-10-21');
const TP_UTIL = tp('how-much-does-it-cost-to-get-utilities-on-land', '2026-10-02');
const LILY = s('Lily Ann Cabinets', 'www.lilyanncabinets.com/cabinet-articles/sink-installation-cost/', '2026-11-17');
const HOMESTAR = s('HomeStar Appliances', 'homestarappliances.com/2026/07/14/budget-for-new-appliances/', '2026-07-14');
const DTS = s('Design Transition Studio', 'designtransitionstudio.com/average-cost-appliances-u-s/', '2026-03-20');
const RENHIVE = s('Renhive', 'renhive.com/kitchen-appliance-cost/', '2026-09');
const ELECTRIFY = s('Electrify Atlas', 'electrifyatlas.com/blog/mini-split-costs', '2026-08-04');
const FIXR_MINI = fixr('ductless-heat-pump', '2026-11-23');
const FIXR_WH = fixr('electric-water-heater-installation', '2026-01-27');
const BATH_TODAY = s('Today’s Homeowner', 'todayshomeowner.com/bathroom/cost/bathroom-remodel-cost/', '2025-09-03');

const a = (group: PlanGroup, label: string, unit: AllowanceUnit, low: number, high: number, mid: number, includes: string, figures: string, sources: MarketSource[], weak?: string): PlanAverage => ({
  group, label, unit, low, high, mid, includes, method: `Mean of the sources’ averages or midpoints (${figures}), rounded.`, sources, ...(weak ? { weak } : {}),
});
const later = (x: PlanAverage): PlanAverage => ({ ...x, researched: '2027-01-01' });
const DISAGREE = 'The sources disagree widely.';

const THUMB = (page: string) => s('Thumbtack', `www.thumbtack.com/p/${page}`, '2026-06-16');
export const PLAN_AVERAGES = {
  ...FINISH_AVERAGES,
  // looked up 2026-12-28; four other guides give no figure for exterior pairs
  'plan.doorFrench': a('outside', 'French door, exterior pair', 'ea', 1250, 6500, 3190, 'Exterior French doors, installed in an opening that is ready. The opening in the steel is counted apart.', '3,500; 2,875', [lc('french-door-cost-estimator-typical-prices-installation', '2026-10-04'), s('Bob Vila', 'www.bobvila.com/articles/cost-to-install-french-doors/', '2023-03-28')], 'Two sources only, and one does not say whether its figure is for a pair.'),
  'plan.doorInside': a('inside', 'Interior door, hinged', 'ea', 200, 940, 595, 'Prehung interior door about 30 to 34 × 80 in, installed. Not an exterior door.', '550; 667; 536; 620', [lc('cost-install-interior-prehung-door-complete-price', '2026-08-17'), hw('prehung_door'), fixr('install-interior-door', '2025-01-31'), THUMB('interior-door-installation-cost')]),
  'plan.doorPocket': a('inside', 'Interior door, pocket', 'ea', 345, 4500, 1525, 'Pocket door with its frame, installed in a new wall where the source says so.', '2,800; 1,540; 1,050; 698', [lc('cavity-slider-pocket-door-cost-installation-prices', '2026-11-02'), hw('pocket_door'), fixr('pocket-door-installation', '2025-01-31'), THUMB('price-to-install-pocket-door')], DISAGREE),
  // looked up 2026-12-27
  'plan.doorBarn': a('inside', 'Interior door, sliding on a track (barn door)', 'ea', 250, 2550, 1420, 'One interior barn door with its track and hardware, installed. No framing.', '1,658; 1,100; 1,500', [fixr('barn-door-installation', '2024-01-02'), lc('barn-door-cost-installation-prices', '2026-10-27'), s('Airtasker', 'www.airtasker.com/us/costs/door-installation/barn-door-installation-cost', '2026-12-02')]),
  'plan.doorBifold': a('inside', 'Interior door, bifold', 'ea', 150, 1400, 555, 'Bifold closet door, installed.', '633; 700; 325', [hw('bifold_door'), lc('closet-door-installation-cost', '2026-01-22'), s('Bob Vila', 'www.bobvila.com/articles/door-installation-cost/', '2024-04-23')], DISAGREE),

  'plan.wiring': a('electrical', 'Wiring of a new home', 'sf', 3, 12, 5.25, 'Wiring, outlets and switches, per square foot of floor. One source also includes ordinary light fixtures. Panel not included.', '4.50; 4.00; 6.00; 6.50', [fixr('electrical-wiring', '2025-01-31'), TOH_ELEC, lc('electrical-cost-per-square-foot-homes', '2025-10-18'), ctb('new-construction-electrical-cost')]),
  'plan.panel': a('electrical', 'Electrical panel, about 200 A', 'ea', 1300, 6000, 2350, 'Panel installed. Some of the figures are for replacing one.', '2,228; 2,150; 2,000; 3,000', [fixr('electrical-wiring', '2025-01-31'), TOH_ELEC, lc('electrical-cost-per-square-foot-homes', '2025-10-18'), s('VoltFlow', 'www.voltflow.net/blog/cost-to-connect-electricity-to-a-new-house-2026', '2026-10')]),
  'plan.ceilingFan': a('electrical', 'Ceiling fan', 'ea', 100, 1120, 505, 'Fan and installation. One source includes its wiring, the others may be labor only.', '893; 375; 250', [hw('ceiling_fan'), TOH_ELEC, s('Today’s Homeowner', 'todayshomeowner.com/electrical/cost/electrician-cost/', '2025-04-04')], DISAGREE),

  'plan.roughBath': a('plumbing', 'Bathroom pipes', 'ea', 1500, 6000, 3250, 'Supply, drain and vent pipes for one full bathroom. No fixtures.', '2,500; 4,000', [lc('construction-plumbing-rough-cost', '2026-10-07'), s('EstimationPro', 'estimationpro.ai/tools/blog/plumbing-rough-in-cost', '2026-05-21')]),
  'plan.roughKitchen': a('plumbing', 'Kitchen pipes', 'ea', 800, 2200, 1400, 'Pipes for the sink, dishwasher and refrigerator.', '1,400', [lc('construction-plumbing-rough-cost', '2026-10-07')], 'One source only.'),
  'plan.roughFixture': a('plumbing', 'Laundry pipes', 'ea', 400, 900, 650, 'Pipes for one more fixture.', '650', [s('EstimationPro', 'estimationpro.ai/tools/blog/plumbing-rough-in-cost', '2026-05-21')], 'One source only.'),
  'plan.toilet': a('plumbing', 'Toilet', 'ea', 250, 1300, 785, 'Toilet and installation.', '893; 900; 525; 825', [hw('toilet'), TOH_BATH, FIXR_BATH, BATH_TODAY]),
  'plan.vanity': a('plumbing', 'Bathroom sink with vanity', 'ea', 1200, 5200, 2300, 'Cabinet, top, sink and faucet, installed.', '1,500; 3,450; 2,013', [TOH_BATH, FIXR_BATH, hw('bathroom_vanity'), LILY], 'Each figure adds up separate parts.'),
  'plan.shower': a('plumbing', 'Shower', 'ea', 1200, 7000, 3600, 'Prefabricated or basic shower, installed. A custom tiled shower costs much more.', '4,765; 3,000; 3,000', [TOH_BATH, toh('bathrooms/walk-in-shower-cost', '2026-10-07'), ic('cost-to-install-shower', '2023-08-04'), FIXR_BATH]),
  'plan.bathtub': a('plumbing', 'Bathtub', 'ea', 1200, 4500, 2500, 'Bathtub and installation.', '1,915; 2,225; 2,850; 3,000', [hw('bathtub'), TOH_BATH, BATH_TODAY, FIXR_BATH]),
  'plan.kitchenSink': a('plumbing', 'Kitchen sink with faucet', 'ea', 350, 2000, 890, 'Sink, faucet and installation.', '475; 1,300', [s('RenovCost', 'renovcost.com/repair-cost/kitchen-sink-install', '2026-07'), LILY], DISAGREE),
  'plan.heaterTank': a('plumbing', 'Water heater with tank', 'ea', 300, 2300, 1300, 'Electric tank, installed. Two of the figures cover any fuel.', '1,150; 1,750; 1,050', [FIXR_WH, toh('plumbing/21312408/water-heater-installation-cost', '2026-06-17'), BV_CONT]),
  'plan.heaterTankless': a('plumbing', 'Tankless water heater, electric', 'ea', 650, 2750, 1700, 'Installed. A larger electrical service is not included. One guide gives $1,650 to $3,500 for gas.', '1,575; 1,800', [toh('plumbing/tankless-water-heater-installation-cost', '2026-06-12'), FIXR_WH]),

  'plan.zoneFirst': a('hvac', 'Mini-split, outdoor unit with its first indoor unit', 'ea', 500, 8000, 4250, 'Equipment and installation of one outdoor and one indoor unit.', '3,500; 2,750; 3,950; 5,750; 5,500; 4,000', [FIXR_MINI, toh('heating-cooling/split-ac-installation-cost', '2026-08-28'), ic('cost-to-install-ductless-mini-split', '2023-08-21'), ELECTRIFY, s('NestPriced', 'nestpriced.com/heat-pumps/mini-split-installation-cost-2026/', '2026-11-21'), s('Bryant', 'www.bryant.com/en/us/products/ductless-systems/mini-split-cost/', 'no date stated')]),
  'plan.zoneNext': a('hvac', 'Mini-split, each further indoor unit', 'ea', 1500, 3000, 2375, 'Equipment and installation, on an outdoor unit already counted.', '2,500; 2,250', [FIXR_MINI, ELECTRIFY]),
  'plan.centralUnit': later(a('hvac', 'Central heat pump with its air handler', 'ea', 5000, 15000, 10300, 'Equipment and installation on ducts that are there.', '8,350; 8,042; 14,529', [fixr('heat-pump', '2026-01-22'), toh('heating-cooling/heat-pump-cost', '2026-10-14'), s('EnergySage', 'www.energysage.com/green-heating-and-cooling/air-source-heat-pumps/costs-and-benefits-air-source-heat-pumps/', '2026-03-19')], 'Mostly prices of replacing one.')),
  'plan.ducts': later(a('hvac', 'Ducts', 'lf', 5.43, 26, 15.7, 'Insulated flexible duct, material and work. Cuts through container steel are not in it.', 'the middle of 5.43 and 26', [fixr('ductwork', '2025-08-29')], 'One source only, for a home that had none.')),
  'plan.hood': a('hvac', 'Range hood with duct to outside', 'ea', 700, 2440, 1230, 'Hood and installation (about $755) and a new duct (about $475).', 'hood 714; 750; 797, duct 600; 350', [fixr('range-hood-installation', '2025-01-31'), s('Bob Vila', 'www.bobvila.com/articles/range-hood-installation-cost/', '2023-11-27'), hw('vent_hood')], 'The hood prices may already include some duct.'),
  'plan.bathFan': a('hvac', 'Bathroom fan with duct to outside', 'ea', 250, 950, 540, 'Fan, duct and wiring.', '616; 400; 600', [hw('bathroom_fan'), s('The Roofing Brief', 'theroofingbrief.com/bathroom-exhaust-fan-installation-cost/', '2026-10-13')], 'Two of the three figures are quoted second-hand.'),

  'plan.cabinets': a('kitchen', 'Kitchen cabinets', 'lf', 100, 650, 295, 'Installed, between stock and semi-custom cabinets.', '200; 390', [fixr('cabinets-installation', '2026-01-22'), s('HomeLight', 'homelight.com/blog/cost-of-kitchen-cabinets-installed/', '2026-01-06'), ic('new-cabinets-cost-guide', '2023-09-06')]),
  'plan.countertop': a('kitchen', 'Kitchen countertop', 'sf', 15, 200, 75, 'Between laminate and quartz.', '44; 106', [fixr('install-kitchen-countertop', '2026-01-28'), ic('new-countertop-cost-guide', '2023-09-07')]),
  'plan.fridge': a('kitchen', 'Refrigerator', 'ea', 600, 2500, 1550, 'Appliance only.', '1,350; 1,450; 1,850', [HOMESTAR, RENHIVE, DTS]),
  'plan.range': a('kitchen', 'Range', 'ea', 500, 2500, 1135, 'Appliance only.', '1,100; 950; 1,350', [HOMESTAR, RENHIVE, DTS]),
  'plan.dishwasher': a('kitchen', 'Dishwasher', 'ea', 400, 1200, 840, 'Appliance only.', '775; 1,000; 750', [HOMESTAR, RENHIVE, DTS]),
  'plan.washer': a('kitchen', 'Washer', 'ea', 400, 1200, 925, 'Appliance only.', '1,050; 800', [HOMESTAR, DTS]),
  'plan.dryer': a('kitchen', 'Dryer', 'ea', 400, 1200, 875, 'Appliance only.', '950; 800', [HOMESTAR, DTS]),

  'plan.cutDoor': a('steel', 'Door opening in a container wall', 'ea', 400, 2500, 1085, 'Cut and framed. The door is not included.', '1,000; 600; 1,650', [HAMMERIO, YES, COMPASS]),
  'plan.cutWindow': a('steel', 'Window opening in a container wall', 'ea', 300, 2000, 965, 'Cut and framed. The window is not included.', '1,400; 500; 1,000', [HAMMERIO, YES, COMPASS]),
  'plan.cutLarge': a('steel', 'Large opening in a container wall', 'ea', 600, 5000, 2600, 'Cut and framed, for sliding doors, picture windows and other openings 5 ft wide or more.', '3,500; 1,050; 3,250', [HAMMERIO, YES, s('Container Reference', 'containerreference.com/modifications', '2026-08')], DISAGREE),
  'plan.wallRemoved': a('steel', 'Wall removed between two containers', 'ea', 3000, 20000, 9750, 'Cutting, with a beam. Openings wider than 8 ft count as one. Each is priced by its length: from the source that prices an opening ($3,000 to $8,000), taken at 8 ft, to the one that prices a whole side wall ($8,000 to $20,000), taken at 40 ft. Neither source gives a length: that is an assumption of this estimate. The engineer’s design decides the steel.', '14,000; 5,500', [HAMMERIO, COMPASS], 'One source for each end of the scale, and neither states a length or lists the steel.'),

  'plan.pier': a('base', 'Concrete pier', 'ea', 350, 1000, 745, 'Pier large enough to carry a container corner.', '800; 687', [lc('concrete-pier-foundation-cost-installation-pricing', '2026-10-22'), lc('shipping-container-home-foundation-cost-2', '2026-10-15'), YES], 'Two of the inputs are job totals divided by the number of piers.'),
  'plan.slab': a('base', 'Slab foundation', 'sf', 4, 22, 11.8, 'Poured slab, per square foot.', '9; 13; 9.60; 15.60', [fixr('concrete-foundation', '2026-02-13'), lc('shipping-container-home-foundation-cost-2', '2026-10-15'), BV_CONT, HAMMERIO]),
  'plan.delivery': a('base', 'Delivery of a container', 'ea', 150, 3000, 1120, 'Local or regional truck. Distance decides the price.', '1,087; 475; 1,750; 1,167', [s('Conexwest', 'www.conexwest.com/blog/how-much-does-shipping-container-delivery-cost', 'no date stated'), HAMMERIO, lc('how-much-does-it-cost-build-shipping-container-home', '2026-10-05'), COMPASS], DISAGREE),
  'plan.crane': a('base', 'Crane, one visit', 'ea', 500, 2500, 1325, 'Small crane setting empty containers.', '1,250; 1,250; 1,500', [s('Rigging Force', 'riggingforce.com/resources/shipping-container-crane-cost/', '2026-12-20'), lc('shipping-container-home-foundation-cost-2', '2026-10-15'), CONEX_HOME]),

  // looked up 2026-12-30. Coverings laid over the containers; the frame of a separate roof is in none of them
  'plan.roofMembrane': a('roof', 'Roof covering, TPO or EPDM membrane', 'sf', 4.5, 13, 8, 'Low-slope membrane roof, installed. Without added insulation. The same figure as a flat roof drawn on the plan.', '7.13; 9.50; 11', [fixr('flat-roof-installation', '2026-01-27'), toh('roofing/flat-roof-replacement-cost', '2026-11-12')]),
  'plan.roofPvc': a('roof', 'Roof covering, PVC membrane', 'sf', 5, 16, 10.5, 'PVC membrane roof with its labor. Removing an old roof and insulation are not included.', '10.50', [fixr('flat-roof-installation', '2026-01-27')], 'One source only.'),
  'plan.roofMetal': a('roof', 'Roof covering, standing-seam metal', 'sf', 10, 16, 13, 'Standing-seam steel, installed. Decking, underlayment and the frame under it may cost extra.', '13', [tp('standing-seam-metal-roof-cost', '2026-08-08')], 'One source only. Another guide gives $8 to $39 for all metals, copper and zinc with them.'),
  'plan.roofCoating': a('roof', 'Coating of the container roofs', 'sf', 1.5, 4.5, 2.75, 'Coating on a metal roof, installed. Repairs of the steel are not included.', '2.50; 3', [lc('metal-roof-coating-cost', '2025-12-19'), s('Roofr', 'roofr.com/blog/roof-coating-101-coating-types-costs-and-when-to-use-it', 'no date stated')]),
  'plan.gutter': a('roof', 'Gutters', 'lf', 6, 20, 11.25, 'Aluminum gutter, installed, per foot of eave. Downspouts may cost extra.', '13; 9.50', [ic('gutter-installation-cost-guide', '2023-09-18'), fixr('aluminum-gutters-installation', '2022-08-19')], 'Both sources are older than three years.'),

  'plan.engineer': a('fees', 'Structural engineering', 'ea', 1500, 8000, 4050, 'Stamped plans for a small or container home.', '5,000; 4,000; 3,750; 4,250; 3,250', [HAMMERIO, COMPASS, lc('structural-engineer-cost-homes', '2025-12-17'), tp('how-much-does-a-structural-engineer-cost-for-a-renovation', '2026-10-25'), CONEX_HOME]),
  'plan.permits': a('fees', 'Building permits', 'ea', 500, 10000, 3500, 'Building permit fees. Impact fees are not included.', '3,250; 1,250; 6,000', [HAMMERIO, BV_CONT, CONEX_HOME], DISAGREE),
  'plan.electricService': a('fees', 'Electric connection', 'ea', 250, 15000, 3850, 'Connection to a line near the lot. A pole, transformer or long run costs much more.', '4,000; 7,500; 875; 3,000', [LC_UTIL, TP_UTIL, BV_CONT, CONEX_HOME], DISAGREE),
  'plan.waterService': a('fees', 'City water connection', 'ea', 1000, 12000, 3750, 'Main near the lot. Two guides put a well at about $8,750 instead.', '4,000; 3,500', [LC_UTIL, TP_UTIL]),
  'plan.sewerService': a('fees', 'City sewer connection', 'ea', 1420, 15000, 5900, 'Main near the lot. Five guides put a septic system at about $9,650 instead.', '5,000; 6,200; 3,464; 9,000', [LC_UTIL, TP_UTIL, ctb('septic-systems-vs-city-sewer'), s('Septic Tank Hub', 'www.septictankhub.com/blog/septic-vs-sewer/', '2026-04-16')], DISAGREE),
  // looked up 2027-01-01 (docs/PRICE-RESEARCH-2027-01-01.md)
  'plan.roughHalf': later(a('plumbing', 'Half bathroom pipes', 'ea', 1000, 3000, 2000, 'Supply, drain and vent pipes for a toilet and a basin. No fixtures.', 'the middle of 1,000 and 3,000', [lc('cost-rough-bathroom-plumbing-price', '2026')], 'One source only.')),
  'plan.laundrySink': later(a('plumbing', 'Laundry, utility or bar sink', 'ea', 792, 1282, 1037, 'Laundry sink put on pipes that are there.', 'the middle of 792 and 1,282', [s('Homewyse', 'www.homewyse.com/services/cost_to_install_laundry_sink.html', '2026-05')], 'One source only, for a laundry sink.')),
  'plan.tubShower': later(a('plumbing', 'Tub with shower', 'ea', 2990, 8150, 5570, 'Tub and shower in one, installed.', 'the middle of 2,990 and 8,150', [s('Modernize', 'modernize.com/?p=57601', '2026-10-30')], 'One source; another has 1,513 to 1,845 for a one-piece unit.')),
  'plan.vanityWall': later(a('plumbing', 'Wall-hung basin', 'ea', 681, 2206, 1350, 'Basin on the wall, installed. What holds it in a container wall is not in it.', '1,310 to 1,390; range from the other source', [s('homeyou', 'www.homeyou.com/bathroom-vanity-installation-cost', '2026-12-07'), s('Fixr', 'fixr.com/comparisons/wall-hung-vs-floor-mounted-vanity', 'no date stated')])),
  'plan.heaterHeatPump': later(a('plumbing', 'Water heater, heat pump', 'ea', 1800, 5000, 3250, 'About 50 gallons, installed.', 'the middle of the average range 2,500 to 4,000', [s('PickHVAC', 'www.pickhvac.com/heat-pump-water-heater-installation-cost/', '2025-07-02'), fixr('install-water-heater', '2026-01-27')])),
  'plan.freshAir': later(a('hvac', 'Fresh air unit with heat recovery', 'ea', 1800, 4500, 3150, 'Unit, ducts and work in a new home.', 'the middle of 1,800 and 4,500; two others 1,900 to 2,500 and 1,200 to 8,000', [s('Rise', 'www.buildwithrise.com/stories/whole-home-erv-hrv-installation-cost-guide', '2026-12-16'), s('Trane', 'www.trane.com/residential/en/resources/blog/is-a-whole-house-ventilator-right-for-my-home/', '2026-05-15'), s('PickHVAC', 'www.pickhvac.com/erv-hrv-fresh-air-ventilation-system-cost-estimates/', '2026-05-22')])),
  'plan.recessed': later(a('electrical', 'Recessed light', 'ea', 176, 529, 245, 'Light and work. The sources do not say how much of the wiring is in it.', '225; 245; 340', [ic('recessed-lighting-cost-guide', '2023'), fixr('recessed-lighting-installation', '2025-01-31'), s('homeyou', 'www.homeyou.com/recessed-lighting-installation-cost', '2026-09-24')])),
  'plan.alarm': later(a('electrical', 'Smoke alarm, wired', 'ea', 70, 250, 112, 'Alarm and work. One that also warns of carbon monoxide costs more.', '112', [fixr('smoke-detector-installation', '2025-01-31'), lc('cost-install-smoke-detector-homewyse-prices-estimates', '2026')])),
  'plan.groundCover': later(a('base', 'Ground cover under the containers', 'sf', 2, 4, 3, 'Sheet on the ground against moisture, laid.', 'the middle of 2 and 4', [tp('how-much-does-crawl-space-vapor-barrier-cost', '2026-10-30')], 'One source only. The sheet alone is $0.05 to $0.60.')),
  'plan.survey': later(a('fees', 'Survey of the lot', 'ea', 1000, 2000, 1500, 'Survey for a new building.', 'the middle of 1,000 and 2,000', [toh('home-finances/land-survey-cost', '2026-04-06')])),
  'plan.soilReport': later(a('fees', 'Soil test and report', 'ea', 1000, 5000, 2700, 'Borings and the report of a soil engineer.', '2,700', [s('Cost To Build House', 'www.costtobuildhouse.com/geotechnical-report-cost', '2026')], 'One source only.')),
  'plan.septic': later(a('base', 'Septic system', 'ea', 3480, 11625, 7500, 'Tank and field of an ordinary system. Aerobic ones cost $10,000 to $20,000, difficult lots more.', '7,500', [toh('plumbing/septic-tank-installation', '2026-03-12')], 'One source only.')),
  'plan.well': later(a('base', 'Well with pump and tank', 'ea', 8000, 25000, 15000, 'Drilling, pump and pressure tank. Depth decides the price.', '15,000', [lc('water-well-system-cost-drilling-pump-installation-prices', '2026'), toh('plumbing/well-installation-cost', '2026-03-30')], DISAGREE)),
  'plan.toiletRent': later(a('during', 'Portable toilet, a month', 'ea', 75, 500, 150, 'Rent with weekly service.', 'the upper end of one guide, inside the range of the other', [s('RentalHawk', 'rentalhawk.com/equipment/portable-toilets/portable-toilets-cost-guide', '2026-02'), fixr('portable-toilets', '2025-01-31')])),
  'plan.tempPower': later(a('during', 'Temporary power', 'ea', 1000, 4000, 2000, 'A temporary connection with its meter.', '2,000', [fixr('temporary-power', '2025-01-31')], 'One source only.')),
  'plan.dumpster': later(a('during', 'Waste container, 20 yd, each time', 'ea', 345, 1362, 679, 'Rent, hauling and dump fee within its weight.', '679', [s('Dumpsters.com', 'www.dumpsters.com/pricing', '2026-09'), THUMB('dumpster-rental-prices')])),
  'plan.yardConcrete': later(a('base', 'Courtyard surface, concrete', 'sf', 4, 15, 9.3, 'Slab on the ground with a plain finish, material and work.', '10, 6.50, 11.47', [ic('cost-to-install-patio', '2023-07-17'), LAWN, hw('concrete_patio')], 'For patios that a truck reaches. Concrete for a closed courtyard has to be pumped or wheeled in.')),
  'plan.yardPavers': later(a('base', 'Courtyard surface, pavers', 'sf', 8, 25, 14.6, 'Concrete pavers, material and work.', '16.50, 12.70', [ic('cost-to-install-patio', '2023-07-17'), LAWN], 'For patios that a truck reaches.')),
  'plan.yardGravel': later(a('base', 'Courtyard surface, gravel', 'sf', 2.35, 16, 7.6, 'Gravel laid, material and work.', '11, 4.28', [ic('cost-to-install-patio', '2023-07-17'), LAWN], 'The sources are far apart: one has 2 to 3 inches of gravel, the other a whole patio.')),
  'plan.yardDrain': later(a('base', 'Courtyard drain, basin with grate', 'ea', 590, 2100, 1345, 'One basin installed at a home. Not a sized drain.', 'the middle of 590 and 2,100', [tp('how-much-does-a-concrete-catch-basin-cost', '2026-07-15')], 'One source only, from reports of two cities.')),
  'plan.yardPipe': later(a('base', 'Drain pipe in the ground from the courtyard', 'lf', 8, 15, 10.25, 'Pipe laid in the ground at a home.', '9, 11.50', [s('Landscaping Network', 'landscapingnetwork.com/drainage/cost.html', 'no date stated'), tp('how-much-does-a-concrete-catch-basin-cost', '2026-07-15')], 'The second has it from HomeGuide. Passing under a container is not in it.')),
} as const satisfies Record<string, PlanAverage>;
/**
 * Work every home may need that has no published average here: the owner enters one sum for each, from a quote or
 * a guess of their own. Without one it is listed as not in the total; it is never counted as nothing.
 */
export const OWN_SUMS = {
  'plan.sumSteel': { group: 'steel', label: 'Extra steel from the engineer', what: 'columns, beams and connections beyond the openings above' },
  'plan.sumSite': { group: 'base', label: 'Soil test and site work', what: 'clearing, grading, driveway, planting; land is not part of it' },
  'plan.sumDrainage': { group: 'base', label: 'Rain drainage around the home', what: 'it depends on the lot and the soil' },
  'plan.sumOutside': { group: 'base', label: 'Outside paint or cladding, roof covering and gutters', what: 'your own sum takes the place of the prices for paint, siding, roof covering and gutters' },
  'plan.sumFees': { group: 'fees', label: 'Impact fees and long utility runs', what: 'they depend on the authority and the lot' },
  'plan.sumTax': { group: 'fees', label: 'Sales tax', what: 'not added: the rates do not part materials from work' },
} as const satisfies Readonly<Record<string, { group: PlanGroup; label: string; what: string }>>;
/** Dollars for bringing one container over a known distance: one source (Conexwest, read 2027-01-01), by the mile past 200. */
export function deliveryRate(miles: number): { low: number; mid: number; high: number } {
  if (miles <= 50) return { low: 300, mid: 550, high: 800 };
  if (miles <= 200) return { low: 800, mid: 1300, high: 1800 };
  return { low: Math.max(800, 2 * miles), mid: Math.max(1300, 3.75 * miles), high: Math.max(1800, 5 * miles) };
}
/** Dollars for a removed wall at the two lengths its sources are taken at (see plan.wallRemoved), and in between by length. */
const WALL_AT = [
  { mm: 2438, low: 3000, mid: 5500, high: 8000 },
  { mm: 12192, low: 8000, mid: 14000, high: 20000 },
] as const;
export function wallRemovedRate(lengthMm: number): { low: number; mid: number; high: number } {
  const [a, b] = WALL_AT;
  const t = Math.min(1, Math.max(0, (lengthMm - a.mm) / (b.mm - a.mm)));
  const at = (k: 'low' | 'mid' | 'high') => Math.round((a[k] + t * (b[k] - a[k])) / 50) * 50;
  return { low: at('low'), mid: at('mid'), high: at('high') };
}
export type OwnSumKey = keyof typeof OWN_SUMS;
export const OWN_SUM_KEYS = Object.keys(OWN_SUMS) as OwnSumKey[];
export type PlanRateKey = keyof typeof PLAN_AVERAGES;
export const PLAN_RATE_KEYS = Object.keys(PLAN_AVERAGES) as PlanRateKey[];
