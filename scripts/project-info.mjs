// Project information for the app: release, development status (computed from
// docs/status/acceptance.json) and the recent changelog (parsed from docs/CHANGELOG.md).
// Used by scripts/build-web.mjs (bundled into the app), scripts/deploy.mjs and `npm run status`.
// Deterministic: depends only on committed files.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WEIGHT = { met: 1, partial: 0.5, open: 0 };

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

/** Validate the acceptance registry and compute percentages. Throws on invalid data. */
export function computeStatus(registry, { root = ROOT, checkEvidence = true } = {}) {
  const errors = [];
  const ids = new Set();
  const areas = registry.areas.map((a) => {
    const counts = { met: 0, partial: 0, open: 0 };
    for (const c of a.criteria) {
      if (ids.has(c.id)) errors.push(`duplicate criterion id ${c.id}`);
      ids.add(c.id);
      if (!(c.status in WEIGHT)) errors.push(`${c.id}: unknown status "${c.status}"`);
      if (!c.text || !c.source) errors.push(`${c.id}: text and source are required`);
      if (c.status !== 'open' && !(c.evidence?.length > 0))
        errors.push(`${c.id}: a ${c.status} criterion needs evidence`);
      if (c.status === 'partial' && !c.note)
        errors.push(`${c.id}: a partial criterion needs a note saying what is missing`);
      if (checkEvidence)
        for (const p of c.evidence ?? [])
          if (!existsSync(join(root, p))) errors.push(`${c.id}: evidence file not found: ${p}`);
      counts[c.status] = (counts[c.status] ?? 0) + 1;
    }
    const total = a.criteria.length;
    const score = counts.met + counts.partial * 0.5;
    return {
      id: a.id,
      name: a.name,
      total,
      ...counts,
      percent: total ? Math.round((score / total) * 100) : 0,
      criteria: a.criteria.map(({ id, text, source, status, note }) => ({
        id,
        text,
        source,
        status,
        ...(note ? { note } : {}),
      })),
    };
  });
  if (errors.length) throw new Error(`docs/status/acceptance.json is invalid:\n  ${errors.join('\n  ')}`);
  const total = areas.reduce((s, a) => s + a.total, 0);
  const score = areas.reduce((s, a) => s + a.met + a.partial * 0.5, 0);
  return {
    updated: registry.updated,
    rule: 'met = 1, partial = 0.5, open = 0; area % = score ÷ criteria in the area; overall % = score ÷ all criteria',
    overall: {
      total,
      met: areas.reduce((s, a) => s + a.met, 0),
      partial: areas.reduce((s, a) => s + a.partial, 0),
      percent: total ? Math.round((score / total) * 100) : 0,
    },
    areas,
    limitations: registry.limitations ?? [],
  };
}

/** Parse the newest `limit` sections of docs/CHANGELOG.md into {title, date, groups:[{heading, items}]} */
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
    changelog: parseChangelog(readFileSync(join(root, 'docs/CHANGELOG.md'), 'utf8')),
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
  console.log(
    `\n${'Overall'.padEnd(32)} ${bar(info.status.overall.percent)} ${String(info.status.overall.percent).padStart(3)}%  (${info.status.overall.total} criteria)`,
  );
  console.log(`Rule: ${info.status.rule}`);
}
