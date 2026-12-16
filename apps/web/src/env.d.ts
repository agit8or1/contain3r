declare module '*.css';

declare module 'contain3r:project-info' {
  export interface Criterion {
    id: string;
    text: string;
    source: string;
    status: 'met' | 'partial' | 'open';
    note?: string;
    /** evidence includes an automated test */
    tested: boolean;
  }
  export interface AreaStatus {
    id: string;
    name: string;
    total: number;
    met: number;
    partial: number;
    open: number;
    percent: number;
    testedPercent: number;
    criteria: Criterion[];
  }
  export interface ChangelogEntry {
    title: string;
    date: string | null;
    groups: { heading: string; items: string[] }[];
  }
  /** status and changelog: loaded on demand from `detailsFile` (scripts/build-web.mjs) */
  export interface ProjectDetails {
    status: {
      updated: string;
      rule: string;
      overall: { total: number; met: number; partial: number; open: number; percent: number; testedPercent: number };
      release: { total: number; met: number; partial: number; open: number; percent: number; criteria: Criterion[] };
      areas: AreaStatus[];
      limitations: string[];
    };
    changelog: ChangelogEntry[];
  }
  const info: {
    release: { version: string; channel: 'development' | 'beta' | 'stable'; phase: { id: string; name: string } };
    detailsFile: string;
  };
  export default info;
}
