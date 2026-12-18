/**
 * @contain3r/model — domain model, validation and calculations.
 * Bundled as the `Contain3rModel` global for the legacy app (legacy/vendor/contain3r-model.js).
 */
export * as catalog from './legacy/catalog.js';
export { ALLOWANCE_DISCLAIMER, ALLOWANCE_KEYS, MARKET_AVERAGES, MARKET_REGION, MARKET_RESEARCHED, LEGACY_PLACEHOLDER_DOLLARS, allowanceSourceText, defaultAllowances } from './legacy/allowances.js';
export type { Allowance, AllowanceTable } from './legacy/allowances.js';
export * from './legacy/geometry.js';
export * from './legacy/derived.js';
export { importDesign, serializeDesign, LIMITS } from './legacy/import.js';
export type { ImportIssue, ImportResult } from './legacy/import.js';
export * from './legacy/types.js';
export { ftStr, money } from './format.js';
export { html, escapeHtml, setHtml, SafeHtml } from './html.js';
export const MODEL_VERSION = '0.1.0';
