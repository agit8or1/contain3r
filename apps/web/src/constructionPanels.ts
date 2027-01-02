/**
 * The construction panels of the Quantities tab (insulation, structure, weatherproofing, roofing, foundation, rates, contractors, cost dashboard) and the cost bar, built into
 * a separate script loaded when the tab first shows them (scripts/build-web.mjs;
 * apps/web/src/constructionPanelsLoader.tsx). React, the editor hooks, the last products check and the server client come
 * from the editor (globalThis.__contain3rShared); model, engine and commands are bundled here
 * (pure code: a second copy shares no state).
 */
export { InsulationSection } from './ui/Insulation';
export { StructureSection } from './ui/Structure';
export { CrossingsSection } from './ui/Crossings';
export { WeatherproofingSection } from './ui/Weatherproofing';
export { RoofingSection } from './ui/Roofing';
export { SiteSection } from './ui/Site';
export { SystemsSection } from './ui/Systems';
export { EnergySection } from './ui/EnergyUse';
export { FoundationSection } from './ui/Foundation';
export { TradeRecordsSection } from './ui/TradeRecords';
export { ContainerSupplySection } from './ui/ContainerSupply';
export { ContractorsSection } from './ui/Contractors';
export { RatesSection } from './ui/Rates';
export { CostDashboardSection } from './ui/CostDashboard';
export { AlternativesSection } from './ui/Alternatives';
export { ChecklistSection } from './ui/Checklist';
export { CostBar } from './ui/CostBar';
export { InspectorSection } from './ui/ConstructionInspector';
