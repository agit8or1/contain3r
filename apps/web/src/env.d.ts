declare module '*.css';

declare module 'contain3r:project-info' {
  export interface Criterion {
    id: string;
    text: string;
    source: string;
    status: 'met' | 'partial' | 'open';
    note?: string;
  }
  export interface AreaStatus {
    id: string;
    name: string;
    total: number;
    met: number;
    partial: number;
    open: number;
    percent: number;
    criteria: Criterion[];
  }
  export interface ChangelogEntry {
    title: string;
    date: string | null;
    groups: { heading: string; items: string[] }[];
  }
  const info: {
    release: { version: string; channel: 'development' | 'beta' | 'stable'; phase: { id: string; name: string } };
    status: {
      updated: string;
      rule: string;
      overall: { total: number; met: number; partial: number; percent: number };
      areas: AreaStatus[];
      limitations: string[];
    };
    changelog: ChangelogEntry[];
  };
  export default info;
}
