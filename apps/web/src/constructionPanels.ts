/**
 * The construction panels of the Quantities tab (insulation, structure, weatherproofing, roofing, foundation), built into
 * a separate script loaded when the tab first shows them (scripts/build-web.mjs;
 * apps/web/src/constructionPanelsLoader.tsx). React, the editor hooks and the server client come
 * from the editor (globalThis.__contain3rShared); model, engine and commands are bundled here
 * (pure code: a second copy shares no state).
 */
export { InsulationSection } from './ui/Insulation';
export { StructureSection } from './ui/Structure';
export { WeatherproofingSection } from './ui/Weatherproofing';
export { RoofingSection } from './ui/Roofing';
export { FoundationSection } from './ui/Foundation';
