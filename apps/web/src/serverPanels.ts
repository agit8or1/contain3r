/**
 * The server, supplier, catalog and data-source dialogs, built into a separate script loaded when
 * one of them is first opened (scripts/build-web.mjs; apps/web/src/serverPanelsLoader.tsx). React,
 * the editor hooks and the server client come from the editor (globalThis.__contain3rShared).
 */
export { ServerContent } from './ui/Server';
export { DataSourcesContent, ProductSearchContent } from './ui/DataSources';
