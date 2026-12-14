// Project information for the app: release, development status (computed from
// docs/status/acceptance.json) and the recent changelog (parsed from CHANGELOG.md).
// Used by scripts/build-web.mjs (bundled into the app), scripts/deploy.mjs and `npm run status`.
// Deterministic: depends only on committed files.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WEIGHT = { met: 1, partial: 0.5, open: 0 };
/** Evidence that is an automated test (counts toward testing completion). */
export const isTestFile = (p) => /(^|\/)(test|tests)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(p);

export function channelOf(version) {
  const pre = /^\d+\.\d+\.\d+(?:-([0-9A-Za-z.-]+))?$/.exec(version);
  if (!pre) throw new Error(`release.json: "${version}" is not a semantic version`);
  if (!pre[1]) return 'stable';
  if (/^dev/.test(pre[1])) return 'development';
  if (/^(beta|rc)/.test(pre[1])) return 'beta';
  return 'development';
}

export function readRelease(root = ROOT) {
  const r = JSON.parse(readFileSync(join(root, 'release.json'), 'utf8'));
  return { version: r.version, channel: channelOf(r.version), phase: r.phase };
}

/**
 * Validate the acceptance registry and compute the three separate measures:
 * - development: met = 1, partial = 0.5, open = 0 (implemented counts, tested or not);
 * - testing: the same score, counted only where the evidence includes an automated test;
 * - release readiness: the registry's release criteria (not part of development).
 * Throws on invalid data.
 */
export function computeStatus(registry, { root = ROOT, checkEvidence = true } = {}) {
  const errors = [];
  const ids = new Set();
  const check = (c) => {
    if (ids.has(c.id)) errors.push(`duplicate criterion id ${c.id}`);
    ids.add(c.id);
    if (!(c.status in WEIGHT)) errors.push(`${c.id}: unknown status "${c.status}"`);
    if (!c.text || !c.source) errors.push(`${c.id}: text and source are required`);
    if (c.status !== 'open' && !(c.evidence?.length > 0)) errors.push(`${c.id}: a ${c.status} criterion needs evidence`);
    if (c.status === 'partial' && !c.note) errors.push(`${c.id}: a partial criterion needs a note saying what is missing`);
    if (checkEvidence) for (const p of c.evidence ?? []) if (!existsSync(join(root, p))) errors.push(`${c.id}: evidence file not found: ${p}`);
  };
  const tested = (c) => (c.evidence ?? []).some(isTestFile);
  const summarise = (list) => {
    const counts = { met: 0, partial: 0, open: 0 };
    let testScore = 0;
    for (const c of list) {
      check(c);
      counts[c.status] = (counts[c.status] ?? 0) + 1;
      if (tested(c)) testScore += WEIGHT[c.status] ?? 0;
    }
    const total = list.length;
    const score = counts.met + counts.partial * 0.5;
    return {
      total,
      ...counts,
      score,
      testScore,
      percent: total ? Math.round((score / total) * 100) : 0,
      testedPercent: total ? Math.round((testScore / total) * 100) : 0,
      criteria: list.map(({ id, text, source, status, note, evidence }) => ({ id, text, source, status, tested: tested({ evidence }), ...(note ? { note } : {}) })),
    };
  };
  const areas = registry.areas.map((a) => ({ id: a.id, name: a.name, ...summarise(a.criteria) }));
  const total = areas.reduce((s, a) => s + a.total, 0);
  const score = areas.reduce((s, a) => s + a.score, 0);
  const testScore = areas.reduce((s, a) => s + a.testScore, 0);
  // rel-10 is computed, never set by hand
  const allAreas80 = areas.every((a) => a.percent >= 80);
  const relList = (registry.release?.criteria ?? []).map((c) =>
    c.id === 'rel-10' ? { ...c, status: allAreas80 ? 'met' : 'open', evidence: allAreas80 ? ['docs/status/acceptance.json'] : undefined } : c,
  );
  const release = summarise(relList);
  if (errors.length) throw new Error(`docs/status/acceptance.json is invalid:\n  ${errors.join('\n  ')}`);
  const pct = (x) => (total ? Math.round((x / total) * 100) : 0);
  return {
    updated: registry.updated,
    rule: 'met = 1, partial = 0.5, open = 0; area % = score ÷ criteria in the area; overall % = score ÷ all criteria. Testing counts only criteria whose evidence includes an automated test. Release readiness uses the separate release criteria.',
    overall: {
      total,
      met: areas.reduce((s, a) => s + a.met, 0),
      partial: areas.reduce((s, a) => s + a.partial, 0),
      open: areas.reduce((s, a) => s + a.open, 0),
      percent: pct(score),
      testedPercent: pct(testScore),
    },
    release: { total: release.total, met: release.met, partial: release.partial, open: release.open, percent: release.percent, criteria: release.criteria },
    areas,
    limitations: registry.limitations ?? [],
  };
}

/** Parse the newest `limit` sections of CHANGELOG.md into {title, date, groups:[{heading, items}]} */
export function parseChangelog(text, limit = 6) {
  const out = [];
  let cur = null;
  let group = null;
  for (const raw of text.split('\n')) {
    const h2 = /^## (.+)$/.exec(raw);
    if (h2) {
      if (out.length >= limit) break;
      const m = /^(.*?)\s+—\s+(\d{4}-\d{2}-\d{2})/.exec(h2[1]);
      cur = { title: clean(m ? m[1] : h2[1]), date: m ? m[2] : null, groups: [] };
      out.push(cur);
      group = null;
      continue;
    }
    if (!cur) continue;
    const h3 = /^### (.+)$/.exec(raw);
    if (h3) {
      group = { heading: clean(h3[1]), items: [] };
      cur.groups.push(group);
      continue;
    }
    const li = /^- (.+)$/.exec(raw);
    if (li) {
      if (!group) cur.groups.push((group = { heading: 'Notes', items: [] }));
      group.items.push(clean(li[1]));
    } else if (group?.items.length && /^ {2}\S/.test(raw))
      group.items[group.items.length - 1] += ' ' + clean(raw.trim());
  }
  return out;
}
const clean = (s) =>
  s
    .replace(/\*\*|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();

export function projectInfo(root = ROOT) {
  return {
    release: readRelease(root),
    status: computeStatus(JSON.parse(readFileSync(join(root, 'docs/status/acceptance.json'), 'utf8')), { root }),
    changelog: parseChangelog(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')),
  };
}

// CLI: npm run status
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const info = projectInfo();
  const bar = (p) => '█'.repeat(Math.round(p / 5)).padEnd(20, '░');
  console.log(
    `Contain3r ${info.release.version} (${info.release.channel}) — phase ${info.release.phase.id}: ${info.release.phase.name}\n`,
  );
  for (const a of info.status.areas)
    console.log(
      `${a.name.padEnd(32)} ${bar(a.percent)} ${String(a.percent).padStart(3)}%  (${a.met} met, ${a.partial} partial, ${a.open} open)`,
    );
  const o = info.status.overall;
  console.log(`\n${'Development (overall)'.padEnd(32)} ${bar(o.percent)} ${String(o.percent).padStart(3)}%  (${o.total} criteria: ${o.met} met, ${o.partial} partial, ${o.open} open)`);
  console.log(`${'Testing'.padEnd(32)} ${bar(o.testedPercent)} ${String(o.testedPercent).padStart(3)}%  (criteria proven by automated tests)`);
  const r = info.status.release;
  console.log(`${'Release readiness'.padEnd(32)} ${bar(r.percent)} ${String(r.percent).padStart(3)}%  (${r.total} release criteria: ${r.met} met, ${r.partial} partial, ${r.open} open)`);
  console.log(`Rule: ${info.status.rule}`);
}
