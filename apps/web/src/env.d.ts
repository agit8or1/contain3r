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

declare module 'contain3r:samples' {
  /** sample names and facts; the designs are in `file`, loaded on demand (scripts/build-web.mjs) */
  const samples: {
    index: { id: string; name: string; description: string; storeys: number; boxes: number; beds: number; baths: number; areaSf: number }[];
    file: string;
  };
  export default samples;
}

declare module 'contain3r:reports' {
  /** the report builders and writers script, loaded on demand (scripts/build-web.mjs) */
  const reports: { file: string };
  export default reports;
}

declare module 'contain3r:server-panels' {
  /** the server dialogs script, loaded on demand (scripts/build-web.mjs) */
  const panels: { file: string };
  export default panels;
}
declare module 'contain3r:construction-panels' {
  /** the insulation, structure and weatherproofing panels script, loaded on demand (scripts/build-web.mjs) */
  const panels: { file: string };
  export default panels;
}
declare module 'contain3r:dialogs' {
  /** the samples, build plans, allowances and help dialogs script, loaded on demand (scripts/build-web.mjs) */
  const dialogs: { file: string };
  export default dialogs;
}
declare module 'contain3r:wizard' {
  /** the design wizard script, loaded on demand (scripts/build-web.mjs) */
  const wizard: { file: string };
  export default wizard;
}
declare module 'contain3r:view3d' {
  /** the 3D engine script (three.js, viewport, pane), loaded on demand (scripts/build-web.mjs) */
  const view3d: { file: string };
  export default view3d;
}
