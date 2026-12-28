/** The survey or soil report attached to the site conditions is listed in the plans (directive 2026-12-27, section 7). */
import { expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { buildPlans } from '../src/buildplans.js';

it('each file once, with its fingerprint, and named at the entries it answers', () => {
  const file = { name: 'survey.pdf', mediaType: 'application/pdf', bytes: 204800, sha256: 'ab'.repeat(32) };
  const d: Design = { ...sampleDesign('garden-studio')!, conditions: { setbacks: { value: '25 ft', source: 'official', file }, easements: { value: 'none', source: 'official', reference: 'Sheet 1', file }, soil: { value: 'Sand', source: 'own' } } };
  const site = buildPlans({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['foundation'] } as never).doc.sections.find((s) => s.heading === 'Conditions at the site')!;
  expect(site.paragraphs!.filter((p) => /survey\.pdf/.test(p))).toEqual([expect.stringMatching(/1\. survey\.pdf \(200 KB, fingerprint abababababab\)\. The program does not read them/)]);
  const source = (what: string) => site.table!.rows.find((r) => r[1] === what)![3];
  expect([source('Setbacks'), source('Easements'), source('Soil')]).toEqual([expect.stringMatching(/: file 1$/), expect.stringMatching(/: Sheet 1: file 1$/), expect.not.stringMatching(/file/)]);
});
