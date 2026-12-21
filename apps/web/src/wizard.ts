/**
 * The design wizard, built into a separate script loaded when it is first opened
 * (scripts/build-web.mjs; apps/web/src/wizardLoader.tsx). React and the editor hooks come from the
 * editor (globalThis.__contain3rShared); the wizard's builder and model code are bundled here.
 */
export { WizardContent } from './ui/Wizard';
