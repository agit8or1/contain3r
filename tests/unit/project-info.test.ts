/**
 * Development status is computed from documented acceptance criteria, never typed in:
 * the rules (met 1, partial ½, open 0), validation of the registry (evidence must exist,
 * partial needs a note), semantic version channels and changelog parsing.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { channelOf, computeStatus, parseChangelog, projectInfo } from '../../scripts/project-info.mjs';

const ROOT = resolve(__dirname, '../..');
const crit = (id: string, status: string, extra: object = {}) => ({
  id,
  text: 't',
  source: 's',
  status,
  evidence: status === 'open' ? [] : ['package.json'],
  ...(status === 'partial' ? { note: 'n' } : {}),
  ...extra,
});

describe('development status', () => {
  it('scores met 1, partial ½, open 0 per area and overall (hand-checked)', () => {
    const st = computeStatus(
      {
        updated: '2026-12-13',
        areas: [
          {
            id: 'a',
            name: 'A',
            criteria: [crit('a1', 'met'), crit('a2', 'partial'), crit('a3', 'open'), crit('a4', 'open')],
          },
          { id: 'b', name: 'B', criteria: [crit('b1', 'met'), crit('b2', 'met')] },
        ],
      },
      { root: ROOT },
    );
    expect(st.areas.map((a: { percent: number }) => a.percent)).toEqual([38, 100]); // 1.5/4 = 37.5 → 38
    // package.json is not a test file, so nothing here is proven by an automated test
    expect(st.overall).toEqual({ total: 6, met: 3, partial: 1, open: 2, percent: 58, testedPercent: 0 }); // 3.5/6 = 58.3
    expect(st.release).toMatchObject({ total: 0, percent: 0 });
  });

  it('testing counts only criteria whose evidence includes an automated test; release readiness is separate (hand-checked)', () => {
    const T = ['tests/unit/project-info.test.ts'];
    const st = computeStatus(
      {
        areas: [
          { id: 'a', name: 'A', criteria: [crit('a1', 'met', { evidence: T }), crit('a2', 'met'), crit('a3', 'partial', { evidence: T }), crit('a4', 'open')] },
        ],
        release: { criteria: [crit('r1', 'met'), crit('r2', 'open'), crit('rel-10', 'open')] },
      },
      { root: ROOT },
    );
    // development 2.5/4 = 62.5 → 63; testing (1 + 0.5)/4 = 37.5 → 38
    expect(st.overall).toMatchObject({ percent: 63, testedPercent: 38 });
    expect(st.areas[0].criteria.map((c: { tested: boolean }) => c.tested)).toEqual([true, false, true, false]);
    // rel-10 is computed (an area below 80 %), never taken from the file: 1/3 → 33
    expect(st.release).toMatchObject({ total: 3, met: 1, open: 2, percent: 33 });
    expect(st.overall.percent).toBe(63); // release criteria do not change development
  });

  it('rejects claims without evidence, missing evidence files, partial without a note, duplicates and unknown statuses', () => {
    const bad = (c: object[]) => () => computeStatus({ areas: [{ id: 'x', name: 'X', criteria: c }] }, { root: ROOT });
    expect(bad([{ ...crit('x1', 'met'), evidence: [] }])).toThrow(/needs evidence/);
    expect(bad([{ ...crit('x1', 'met'), evidence: ['no/such/file.ts'] }])).toThrow(/evidence file not found/);
    expect(bad([{ ...crit('x1', 'partial'), note: undefined }])).toThrow(/needs a note/);
    expect(bad([crit('x1', 'met'), crit('x1', 'open')])).toThrow(/duplicate/);
    expect(bad([crit('x1', 'done')])).toThrow(/unknown status/);
  });

  it('the committed registry is valid and covers the areas the owner listed (2026-12-13 and 2026-12-14 directives)', () => {
    const info = projectInfo(ROOT);
    expect(info.status.areas.map((a: { name: string }) => a.name)).toEqual([
      'Core platform',
      'Backend and database',
      '2D design',
      '3D design',
      'Architectural components',
      'Structural design tools',
      'Interior design',
      'Electrical',
      'Plumbing',
      'HVAC',
      'Product catalog',
      'Product intelligence (optional AI)',
      'Supplier integrations',
      'Material takeoffs',
      'Cost estimation',
      'Procurement',
      'Construction scheduling',
      'Building code screening',
      'Reporting and exports',
      'Security',
      'Testing and quality assurance',
      'Installation and administration',
      'Data sources and product discovery',
      'Provider management',
      'Credential security',
      'Provider permissions',
      'API usage monitoring and spending limits',
      'Document generation',
      'PDF exports',
      'DOCX exports',
      'Excel exports',
      'Furniture and fixture library',
      'Real product 3D models',
      'Construction estimating (directive 2026-12-18)',
      'Visual redesign and rendering (directive 2026-12-26)',
      'Blueprint accuracy (directive 2026-12-26)',
      'Validation and autocorrection (directive 2026-12-27)',
    ]);
    expect(info.status.release.total).toBeGreaterThan(0);
    expect(info.status.overall.testedPercent).toBeLessThanOrEqual(info.status.overall.percent);
    expect(info.status.overall.percent).toBeGreaterThanOrEqual(0);
    expect(info.status.overall.percent).toBeLessThanOrEqual(100);
  });
});

describe('release', () => {
  it('derives the channel from the semantic version', () => {
    expect(channelOf('0.4.0-dev')).toBe('development');
    expect(channelOf('0.4.0-dev.3')).toBe('development');
    expect(channelOf('1.0.0-beta.1')).toBe('beta');
    expect(channelOf('1.0.0-rc.2')).toBe('beta');
    expect(channelOf('1.0.0')).toBe('stable');
    expect(() => channelOf('1.0')).toThrow(/semantic version/);
  });
  it('release.json and package.json agree', () => {
    const r = JSON.parse(readFileSync(resolve(ROOT, 'release.json'), 'utf8'));
    expect(JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).version).toBe(r.version);
  });
});

describe('changelog', () => {
  it('ships the current changelog in the referenced web bundle', () => {
    const dist = resolve(ROOT, 'apps/web/dist');
    const build = JSON.parse(readFileSync(resolve(dist, 'build-info.json'), 'utf8'));
    expect(build.projectInfo).toMatch(/^project-info\.[A-F0-9]{8}\.js$/);
    const details = readFileSync(resolve(dist, build.projectInfo), 'utf8');
    const changelog = parseChangelog(readFileSync(resolve(ROOT, 'CHANGELOG.md'), 'utf8'));
    expect(details).toContain('"changelog":' + JSON.stringify(changelog));
    expect(readFileSync(resolve(dist, build.app), 'utf8')).toContain(build.projectInfo);
  });

  it('parses titles, dates, groups and wrapped items, stripping markdown', () => {
    const md =
      '# Changelog\n\n## [X] First — 2026-12-13 (local)\n\n### Added\n- **Bold** `code` item\n  continued\n- [link](u) two\n\n### Fixed\n- three\n\n## Second — 2026-12-01\n- loose\n\n## Third — 2026-11-01\n';
    const c = parseChangelog(md, 2);
    expect(c).toHaveLength(2);
    expect(c[0]).toEqual({
      title: '[X] First',
      date: '2026-12-13',
      groups: [
        { heading: 'Added', items: ['Bold code item continued', 'link two'] },
        { heading: 'Fixed', items: ['three'] },
      ],
    });
    expect(c[1].groups).toEqual([{ heading: 'Notes', items: ['loose'] }]);
  });
});
