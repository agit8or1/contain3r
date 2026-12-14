// Development status graphics for the README, generated from docs/status/acceptance.json
// through the same computeStatus() the in-app status page uses (one dataset, one rule).
//
//   node scripts/status-graphics.mjs           write docs/status/*.svg
//   node scripts/status-graphics.mjs --check   fail if the committed graphics are out of date
//
// Deterministic: the output depends only on committed files (no clock, no randomness).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, projectInfo } from './project-info.mjs';

const THEMES = {
  light: { bg: '#ffffff', panel: '#f6f8fb', border: '#d8dee8', text: '#0f172a', muted: '#475569', track: '#e2e8f0', dev: '#2563eb', test: '#0d9488', rel: '#7c3aed', faint: '#94a3b8' },
  dark: { bg: '#0d1117', panel: '#161b22', border: '#30363d', text: '#e6edf3', muted: '#9da7b3', track: '#21262d', dev: '#58a6ff', test: '#2dd4bf', rel: '#b392f0', faint: '#6e7681' },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = "font-family=\"-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif\"";

/** Short names for the README grid (the full names stay in the in-app page). */
const SHORT = { intelligence: 'Product intelligence (AI)', install: 'Installation and admin', qa: 'Automated testing' };

function statusSvg(info, theme) {
  const t = THEMES[theme];
  const st = info.status;
  const W = 900;
  const areas = st.areas;
  const rows = Math.ceil(areas.length / 2);
  const top = 150;
  const rowH = 30;
  const H = top + rows * rowH + 56;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">`);
  o.push(`<title id="t">Contain3r development status</title>`);
  o.push(
    `<desc id="d">${esc(`Development ${st.overall.percent}%, testing ${st.overall.testedPercent}%, release readiness ${st.release.percent}%. ${areas.map((a) => `${a.name} ${a.percent}%`).join(', ')}.`)}</desc>`,
  );
  o.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>`);
  o.push(`<g ${FONT}>`);
  o.push(`<text x="28" y="38" font-size="18" font-weight="700" fill="${t.text}">Development status</text>`);
  o.push(
    `<text x="${W - 28}" y="38" font-size="12" fill="${t.muted}" text-anchor="end">${esc(`v${info.release.version} · ${st.overall.total} acceptance criteria · updated ${st.updated}`)}</text>`,
  );
  // the three headline measures
  const heads = [
    ['Development', st.overall.percent, t.dev, `${st.overall.met} met · ${st.overall.partial} partial · ${st.overall.open} open`],
    ['Testing', st.overall.testedPercent, t.test, 'proven by automated tests'],
    ['Release readiness', st.release.percent, t.rel, `${st.release.met} of ${st.release.total} release criteria met`],
  ];
  const cw = (W - 56 - 24) / 3;
  heads.forEach(([label, pct, color, sub], i) => {
    const x = 28 + i * (cw + 12);
    o.push(`<rect x="${x}" y="54" width="${cw}" height="74" rx="10" fill="${t.panel}" stroke="${t.border}"/>`);
    o.push(`<text x="${x + 16}" y="78" font-size="12" fill="${t.muted}">${esc(label)}</text>`);
    o.push(`<text x="${x + 16}" y="108" font-size="28" font-weight="700" fill="${color}">${pct}%</text>`);
    o.push(`<text x="${x + cw - 16}" y="108" font-size="11" fill="${t.muted}" text-anchor="end">${esc(sub)}</text>`);
    o.push(`<rect x="${x + 16}" y="116" width="${cw - 32}" height="5" rx="2.5" fill="${t.track}"/>`);
    if (pct > 0) o.push(`<rect x="${x + 16}" y="116" width="${((cw - 32) * pct) / 100}" height="5" rx="2.5" fill="${color}"/>`);
  });
  // areas, two columns
  const colW = (W - 56 - 24) / 2;
  const nameW = 200;
  const barW = colW - nameW - 46;
  areas.forEach((a, i) => {
    const col = i < rows ? 0 : 1;
    const r = col ? i - rows : i;
    const x = 28 + col * (colW + 24);
    const y = top + r * rowH;
    o.push(`<text x="${x}" y="${y + 13}" font-size="12.5" fill="${t.text}">${esc(SHORT[a.id] ?? a.name)}</text>`);
    o.push(`<rect x="${x + nameW}" y="${y + 3}" width="${barW}" height="12" rx="6" fill="${t.track}"/>`);
    if (a.percent > 0) o.push(`<rect x="${x + nameW}" y="${y + 3}" width="${(barW * a.percent) / 100}" height="12" rx="6" fill="${t.dev}"/>`);
    if (a.testedPercent > 0) o.push(`<rect x="${x + nameW}" y="${y + 12}" width="${(barW * a.testedPercent) / 100}" height="3" rx="1.5" fill="${t.test}"/>`);
    o.push(`<text x="${x + colW}" y="${y + 13}" font-size="12.5" font-weight="600" fill="${t.text}" text-anchor="end">${a.percent}%</text>`);
  });
  const fy = H - 22;
  o.push(`<rect x="28" y="${fy - 9}" width="14" height="8" rx="3" fill="${t.dev}"/>`);
  o.push(`<text x="48" y="${fy - 1}" font-size="11" fill="${t.muted}">development (met = 1, partial = ½)</text>`);
  o.push(`<rect x="262" y="${fy - 6}" width="14" height="3" rx="1.5" fill="${t.test}"/>`);
  o.push(`<text x="282" y="${fy - 1}" font-size="11" fill="${t.muted}">proven by automated tests</text>`);
  o.push(`<text x="${W - 28}" y="${fy - 1}" font-size="11" fill="${t.faint}" text-anchor="end">generated from docs/status/acceptance.json</text>`);
  o.push('</g></svg>');
  return o.join('\n') + '\n';
}

function badge(label, value, color) {
  const lw = 7 * label.length + 14;
  const vw = 7 * value.length + 14;
  const w = lw + vw;
  return (
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(`${label}: ${value}`)}">`,
      `<title>${esc(`${label}: ${value}`)}</title>`,
      `<clipPath id="r"><rect width="${w}" height="20" rx="3"/></clipPath>`,
      `<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${vw}" height="20" fill="${color}"/></g>`,
      `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">`,
      `<text x="${lw / 2}" y="14">${esc(label)}</text><text x="${lw + vw / 2}" y="14">${esc(value)}</text></g></svg>`,
    ].join('') + '\n'
  );
}

export function graphics(root = ROOT) {
  const info = projectInfo(root);
  const st = info.status;
  return {
    'docs/status/dev-status.svg': statusSvg(info, 'light'),
    'docs/status/dev-status-dark.svg': statusSvg(info, 'dark'),
    'docs/status/badge-development.svg': badge('development', `${st.overall.percent}%`, '#2563eb'),
    'docs/status/badge-testing.svg': badge('testing', `${st.overall.testedPercent}%`, '#0d9488'),
    'docs/status/badge-readiness.svg': badge('release readiness', `${st.release.percent}%`, '#7c3aed'),
    'docs/status/badge-version.svg': badge('version', info.release.version, '#0f766e'),
  };
}

if (process.argv[1] && process.argv[1].endsWith('status-graphics.mjs')) {
  const files = graphics();
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([p, s]) => !existsSync(join(ROOT, p)) || readFileSync(join(ROOT, p), 'utf8') !== s);
    if (stale.length) {
      console.error(`Status graphics are out of date: ${stale.map(([p]) => p).join(', ')}\nRun: npm run status:graphics`);
      process.exit(1);
    }
    console.log('Status graphics are current.');
  } else {
    for (const [p, s] of Object.entries(files)) writeFileSync(join(ROOT, p), s);
    console.log(`Wrote ${Object.keys(files).length} files in docs/status/.`);
  }
}
