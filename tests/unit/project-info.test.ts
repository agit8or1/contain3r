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
    expect(st.overall).toEqual({ total: 6, met: 3, partial: 1, percent: 58 }); // 3.5/6 = 58.3
  });

  it('rejects claims without evidence, missing evidence files, partial without a note, duplicates and unknown statuses', () => {
    const bad = (c: object[]) => () => computeStatus({ areas: [{ id: 'x', name: 'X', criteria: c }] }, { root: ROOT });
    expect(bad([{ ...crit('x1', 'met'), evidence: [] }])).toThrow(/needs evidence/);
    expect(bad([{ ...crit('x1', 'met'), evidence: ['no/such/file.ts'] }])).toThrow(/evidence file not found/);
    expect(bad([{ ...crit('x1', 'partial'), note: undefined }])).toThrow(/needs a note/);
    expect(bad([crit('x1', 'met'), crit('x1', 'open')])).toThrow(/duplicate/);
    expect(bad([crit('x1', 'done')])).toThrow(/unknown status/);
  });

  it('the committed registry is valid and covers the 16 areas the owner listed', () => {
    const info = projectInfo(ROOT);
    expect(info.status.areas.map((a: { name: string }) => a.name)).toEqual([
      'Core platform',
      '2D design',
      '3D design',
      'Architectural components',
      'Structural design tools',
      'Backend and database',
      'Product catalog',
      'Supplier integrations',
      'Material takeoffs',
      'Cost estimation',
      'Building code screening',
      'Procurement',
      'Construction scheduling',
      'Reporting and exports',
      'Security',
      'Testing and quality assurance',
    ]);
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
