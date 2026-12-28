/**
 * No template is released without having passed the quality gate (directive R2 2026-12-27, section 30): the report
 * names every one the program offers, found through its own lists, and none with a failed step. After a change to
 * a template or a new one: npm run gate:templates.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { templates } from '../../packages/reports/test/templates.js';

const report = readFileSync(resolve(__dirname, '../../docs/TEMPLATE-QUALITY.md'), 'utf8');
const rows = new Map([...report.matchAll(/^\| .*? \(`((?:sample|wizard):[\w-]+)`\) \| ([^|]+) \|/gm)].map((m) => [m[1]!, m[2]!]));

describe('the quality report of the templates', () => {
  it('names every template the program offers, and no other', () => {
    expect([...rows.keys()].sort()).toEqual(templates().map((t) => t.id).sort());
  });
  it('has none with a failed step', () => {
    expect([...rows].filter(([, r]) => r !== 'Passed')).toEqual([]);
  });
});
