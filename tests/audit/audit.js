// Contain3r audit harness — drives the real legacy app in headless Chromium.
//
// Phase 0 (2026-12-12, commit fdb21fb) baseline: 7 pass / 14 fail / 9 info
// (docs/audit/phase1-results.json). Check IDs are stable so runs are comparable.
// Phase 1 changes to this file: paths follow the app's move to legacy/; internal
// names renamed in the app (history → undoStack, autosave key); checks that
// mutated internal state now drive the real UI path; former "info" findings
// that Phase 1 fixed are now assertions.
//
// Usage: node tests/audit/audit.js        (results → tests/audit/out/, or $AUDIT_OUT)
// Exit code is 1 if any check fails.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = process.env.AUDIT_OUT || path.join(__dirname, 'out');
const SCALE_SIZES = (process.env.AUDIT_SCALE || '10,50,100,250,500').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const rec = (id, pass, detail) => { results.push({ id, pass, detail }); console.log(`${pass === true ? 'PASS' : pass === false ? 'FAIL' : 'INFO'} ${id} :: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.html': 'text/html' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/html' }); res.end(d);
  });
});

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1600, height: 1000 }, acceptDownloads: true, hasTouch: !!opts.hasTouch });
  // Offline except our local server.
  await ctx.route('**/*', r => r.request().url().startsWith('http://127.0.0.1') || r.request().url().startsWith('file:') || r.request().url().startsWith('data:') || r.request().url().startsWith('blob:') ? r.continue() : r.abort());
  const page = await ctx.newPage();
  page._errors = []; page._console = []; page._failed = [];
  page.on('pageerror', e => page._errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page._console.push(m.text()); });
  page.on('requestfailed', r => page._failed.push(r.url()));
  page.on('dialog', d => d.accept(opts.dialogText));
  return { ctx, page };
}

/** Inflate every FlateDecode stream of a jsPDF file and return the concatenated text operators. */
function pdfText(buf) {
  const s = buf.toString('latin1'); let out = ''; let i = 0;
  while ((i = s.indexOf('stream', i)) !== -1) {
    let start = i + 6; if (s[start] === '\r') start++; if (s[start] === '\n') start++;
    const end = s.indexOf('endstream', start); if (end === -1) break;
    try { out += zlib.inflateSync(Buffer.from(s.slice(start, end), 'latin1')).toString('latin1'); } catch { out += s.slice(start, end); }
    i = end + 9;
  }
  return out;
}

const resetToDemo = () => { state.floors = JSON.parse(undoStack[0].key).floors; state.currentFloor = 0; state.selectedId = null; rebuildFloorTabs(); refresh(); };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const URL = `${BASE}/legacy/index.html`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  /* ---------- 1. Load + dependencies (offline: every non-local request is blocked) ---------- */
  let { ctx, page } = await newPage(browser);
  await page.goto(`${BASE}/legacy/`); await page.waitForTimeout(400); // root opens the new editor (ADR 0011); the classic studio lives at /legacy/
  const libs = await page.evaluate(() => ({ three: typeof THREE !== 'undefined' && THREE.REVISION, jspdf: !!window.jspdf, model: typeof Contain3rModel !== 'undefined' && Contain3rModel.MODEL_VERSION, font: document.fonts.check('12px Inter') }));
  rec('load.http', page._errors.length === 0 && page._console.length === 0 && page._failed.length === 0 && !!libs.three && !!libs.model, { libs, errors: page._errors, console: page._console, failedRequests: page._failed });
  await page.screenshot({ path: `${OUT}/01-default-2d.png` });

  // file:// load of the classic studio
  { const { ctx: c2, page: p2 } = await newPage(browser); await p2.goto('file://' + ROOT + '/legacy/index.html'); await p2.waitForTimeout(400);
    const t = await p2.evaluate(() => ({ three: typeof THREE, model: typeof Contain3rModel, containers: state.floors[0].items.filter(i => i.kind === 'container').length }));
    rec('load.file-protocol', t.three === 'object' && t.model === 'object' && t.containers === 2 && p2._errors.length === 0 && p2._console.length === 0, { ...t, errors: p2._errors, console: p2._console }); await c2.close(); }

  /* ---------- 2. Default totals math ---------- */
  const tot = await page.evaluate(() => ({ sqft: $('#tot-sqft').textContent, cost: $('#tot-cost').textContent, bom: [...document.querySelectorAll('#bom-list .bom-row')].map(r => r.innerText.replace(/\s+/g, ' ')), notice: $('#allowance-notice').innerText }));
  // expected (published averages, ADR 0023): 40hc 5000 + 20hc 3850; openings 1950+900+575+1350; deck 38*8*42; finish 480*40
  const expected = 5000 + 3850 + (1950 + 900 + 575 + 1350) + 38 * 8 * 42 + 480 * 40;
  rec('calc.default-total', tot.cost === '$' + expected.toLocaleString() && /not an estimate/i.test(tot.notice), { got: tot.cost, expected, bom: tot.bom, sqft: tot.sqft });

  /* ---------- 3. Palette drag & drop ---------- */
  const before = await page.evaluate(() => state.floors[0].items.length);
  const pal = await page.locator('#pal-containers .palette-item').nth(2).boundingBox();
  const cv = await page.locator('#svg2d').boundingBox();
  await page.mouse.move(pal.x + 20, pal.y + 20); await page.mouse.down();
  await page.mouse.move(cv.x + cv.width * 0.75, cv.y + cv.height * 0.75, { steps: 8 }); await page.mouse.up();
  const after = await page.evaluate(() => ({ n: state.floors[0].items.length, last: state.floors[0].items.at(-1) }));
  rec('ui.palette-drop-container', after.n === before + 1 && after.last.kind === 'container', after.last);

  // drop door near container wall -> attaches
  await page.locator('.tabs button[data-tab=walls]').click();
  const door = await page.locator('#pal-doors .palette-row').first().boundingBox();
  const target = await page.evaluate(() => { const it = state.floors[0].items.at(-1); const r = svg.getBoundingClientRect(); return { x: r.left + r.width / 2 + state.pan.x + (it.x + 10) * state.scale, y: r.top + r.height / 2 + state.pan.y + it.y * state.scale }; });
  await page.mouse.move(door.x + 10, door.y + 10); await page.mouse.down(); await page.mouse.move(target.x, target.y, { steps: 6 }); await page.mouse.up();
  const dr = await page.evaluate(() => state.floors[0].items.at(-1));
  rec('ui.door-attaches-to-wall', !!dr.parentId, dr);

  /* ---------- 4. Keyboard: rotate/dup/delete/undo/redo ---------- */
  const k = await page.evaluate(async () => {
    const f = () => state.floors[0]; const c = f().items.find(i => i.kind === 'container'); state.selectedId = c.id; const out = {};
    const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: k === 'z' || k === 'y' }));
    key('r'); out.rot = f().items.find(i => i.id === c.id).rotation; const n0 = f().items.length; key('d'); out.dup = f().items.length - n0;
    key('Delete'); out.afterDel = f().items.length - n0;
    key('z'); out.afterUndo = state.floors[0].items.length - n0; key('y'); out.afterRedo = state.floors[0].items.length - n0;
    return out;
  });
  rec('ui.keyboard-edit-undo', k.rot === 90 && k.dup === 1 && k.afterDel === 0 && k.afterUndo === 1 && k.afterRedo === 0, k);

  /* ---------- 5. Click-to-select must not create undo steps ---------- */
  const h = await page.evaluate(() => { const n = undoStack.length; const c = state.floors[0].items.find(i => i.kind === 'container'); const g = itemsGroup.querySelector(`[data-id="${c.id}"]`); const r = g.getBoundingClientRect(); return { n, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(h.x, h.y); await page.mouse.click(h.x, h.y);
  const h2 = await page.evaluate(() => undoStack.length);
  rec('bug.select-click-pollutes-history', h2 === h.n, `undo stack ${h.n} -> ${h2} after two plain clicks (no move)`);

  /* ---------- 6. Property edits are autosaved and undoable ---------- */
  const px = await page.evaluate(async () => {
    const c = state.floors[0].items.find(i => i.kind === 'container'); state.selectedId = c.id; renderProps();
    const orig = c.x; const inp = $('#prop-x'); inp.value = '123'; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new Event('change'));
    const saved = JSON.parse(localStorage.getItem('contain3r-autosave')).floors[0].items.find(i => i.id === c.id).x;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    const afterUndo = state.floors[0].items.find(i => i.id === c.id).x;
    return { x: 123, saved, orig, afterUndo };
  });
  rec('bug.prop-edit-not-autosaved', px.saved === 123 && px.afterUndo === px.orig, px);

  /* ---------- 7. Floor elevation follows container type changes (UI path) ---------- */
  const elev = await page.evaluate(() => {
    $('#btn-add-floor').click(); state.currentFloor = 0; rebuildFloorTabs(); refresh();
    for (const c of state.floors[0].items.filter(i => i.kind === 'container')) {
      state.selectedId = c.id; renderProps(); const sel = $('#prop-type'); sel.value = c.type.replace('hc', 'std'); sel.dispatchEvent(new Event('change'));
    }
    const maxGround = Math.max(...state.floors[0].items.filter(i => i.kind === 'container').map(i => CONTAINERS[i.type].heightFt));
    return { floor2Elevation: state.floors[1].elevation, groundMaxHeight: maxGround };
  });
  rec('bug.floor-elevation-stale', elev.floor2Elevation === elev.groundMaxHeight, elev);

  /* ---------- 8. Openings stay on their wall (UI path: change side, type a position past the end) ---------- */
  await page.evaluate(resetToDemo);
  const op = await page.evaluate(() => {
    const c = state.floors[0].items.find(i => i.kind === 'container' && i.type === '40hc');
    const o = state.floors[0].items.find(i => i.kind === 'opening' && i.parentId === c.id && OPENINGS[i.type].kind === 'window');
    state.selectedId = o.id; renderProps();
    const side = $('#prop-side'); side.value = 'E'; side.dispatchEvent(new Event('change'));
    const pos = $('#prop-pos'); pos.value = '30'; pos.dispatchEvent(new Event('input')); pos.dispatchEvent(new Event('change'));
    return { sideLen: CONTAINERS[c.type].widthFt, width: OPENINGS[o.type].widthFt, pos: state.floors[0].items.find(i => i.id === o.id).positionFt, shown: $('#prop-pos').value };
  });
  rec('bug.opening-off-wall-accepted', op.pos + op.width / 2 <= op.sideLen && op.pos - op.width / 2 >= 0 && Number(op.shown) === op.pos, op);

  /* ---------- 9. 3D view, sync, memory ---------- */
  await page.evaluate(resetToDemo);
  await page.click('#view-3d'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/02-default-3d.png` });
  // render between updates, as the live requestAnimationFrame loop does
  const leak = await page.evaluate(() => { const i = current3D.renderer.info.memory; current3D.renderer.render(current3D.scene, current3D.camera); const g0 = i.geometries; for (let n = 0; n < 50; n++) { update3D(); current3D.renderer.render(current3D.scene, current3D.camera); } return { before: g0, after50Updates: current3D.renderer.info.memory.geometries }; });
  rec('perf.3d-geometry-leak', leak.after50Updates <= leak.before * 1.05, leak);

  const st = await page.evaluate(() => { const it = { id: genId(), kind: 'outdoor', type: 'stairs', x: 30, y: 30, rotation: 0, widthFt: 10, lengthFt: 20 }; state.floors[0].items.push(it); update3D(); const g = current3D.itemsRoot.children[0].children.at(-1); const b = new THREE.Box3().setFromObject(g); state.floors[0].items.pop(); update3D(); return { model: [it.widthFt, it.lengthFt], rendered3D: [+(b.max.x - b.min.x).toFixed(2), +(b.max.z - b.min.z).toFixed(2)] }; });
  rec('bug.stairs-2d-3d-mismatch', st.model[0] === st.rendered3D[0] && st.model[1] === st.rendered3D[1], st);

  const rf = await page.evaluate(() => { const it = { id: genId(), kind: 'outdoor', type: 'roofPitched', x: 0, y: 0, rotation: 90, widthFt: 40, lengthFt: 10 }; state.floors[0].items.push(it); update3D(); const m = current3D.itemsRoot.children[0].children.at(-1); const b = new THREE.Box3().setFromObject(m); state.floors[0].items.pop(); update3D(); return { rot2D: 90, extentX3D: +(b.max.x - b.min.x).toFixed(1), extentZ3D: +(b.max.z - b.min.z).toFixed(1), baseY: +b.min.y.toFixed(2), expectedAfterRotation: 'X≈10, Z≈40, base on 9.5 ft containers' }; });
  rec('bug.roof-rotation-ignored-3d', Math.abs(rf.extentX3D - 10) < 0.5 && Math.abs(rf.extentZ3D - 40) < 0.5 && rf.baseY >= 9.5, rf);

  const fo = await page.evaluate(() => { const count = () => { let n = 0; current3D.itemsRoot.traverse(o => { if (o.isMesh) n++; }); return n; }; update3D(); const n0 = count(); state.floors[0].items.push({ id: genId(), kind: 'opening', type: 'window', x: 50, y: 50, rotation: 0, free: true }); update3D(); const n1 = count(); state.floors[0].items.pop(); update3D(); return { meshesBefore: n0, meshesAfter: n1 }; });
  rec('info.free-openings-not-in-3d', fo.meshesAfter === fo.meshesBefore + 1, fo);
  await page.click('#view-2d');

  /* ---------- 10. Export PNG / PDF ---------- */
  await page.evaluate(resetToDemo);
  const [png] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#btn-export-png')]);
  await png.saveAs(`${OUT}/export.png`); rec('export.png', fs.statSync(`${OUT}/export.png`).size > 10000, `${fs.statSync(`${OUT}/export.png`).size} bytes`);
  // put the user at a non-"fit" zoom so a side effect of exportPDF() is observable
  const zoomBefore = await page.evaluate(() => { state.scale = 30; state.pan = { x: 200, y: 100 }; render2D(); return { s: state.scale, p: { ...state.pan } }; });
  page._console = [];
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#btn-export-pdf')]);
  await pdf.saveAs(`${OUT}/export.pdf`); const pdfBuf = fs.readFileSync(`${OUT}/export.pdf`); const pdfRaw = pdfBuf.toString('latin1');
  const pages = (pdfRaw.match(/\/Type \/Page[^s]/g) || []).length;
  await page.waitForTimeout(200);
  const zoomAfter = await page.evaluate(() => ({ s: state.scale, p: { ...state.pan } }));
  rec('export.pdf', pages === 3 && pdfBuf.length < 3 * 1048576 && page._console.length === 0, { pages, bytes: pdfBuf.length, consoleErrors: page._console });
  rec('bug.pdf-export-changes-user-zoom', JSON.stringify(zoomBefore) === JSON.stringify(zoomAfter), { zoomBefore, zoomAfter });
  const text = pdfText(pdfBuf);
  const bom = await page.evaluate(() => { const s = Contain3rModel.computeAllowances(state.floors, state.allowances); return { lines: s.lines.map(l => ({ label: l.label, amount: Contain3rModel.money(l.amountCents, true) })), sum: s.lines.reduce((a, l) => a + l.amountCents, 0), total: s.totalCents, totalStr: Contain3rModel.money(s.totalCents, true) }; });
  const missing = bom.lines.filter(l => !text.includes(l.label.replace(/[()\\]/g, m => '\\' + m)) || !text.includes(l.amount));
  rec('bug.pdf-bom-omits-lines', bom.sum === bom.total && missing.length === 0 && text.includes(bom.totalStr) && /not an estimate/.test(text), { lineCount: bom.lines.length, missing, total: bom.totalStr });
  await page.evaluate(() => { $('#btn-add-floor').click(); state.floors[1].items.push({ id: genId(), kind: 'container', type: '20hc', x: 0, y: 0, rotation: 0 }); refresh(); });
  const [pdf2] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#btn-export-pdf')]);
  await pdf2.saveAs(`${OUT}/export-2floors.pdf`);
  const pages2 = (fs.readFileSync(`${OUT}/export-2floors.pdf`, 'latin1').match(/\/Type \/Page[^s]/g) || []).length;
  rec('info.pdf-single-floor', pages2 === 4, `2-floor design → ${pages2} pages (expected 2 plans + 3D + allowances = 4)`);

  /* ---------- 11. Malicious JSON load -> no script execution ---------- */
  const evil = { version: 2, nextId: 9, floors: [{ name: 'Ground', elevation: 0, items: [{ id: 'i1', kind: 'outdoor', type: 'deck', x: 0, y: 0, rotation: 0, widthFt: '"><img src=x onerror="window.__pwned=1">', lengthFt: 10 }, { id: 'i2', kind: 'container', type: '40hc', x: 0, y: 0 }] }, { name: '<img src=x onerror="window.__pwned=2">', items: [] }] };
  fs.writeFileSync(`${OUT}/evil.json`, JSON.stringify(evil));
  await page.setInputFiles('#file-load', `${OUT}/evil.json`); await page.waitForTimeout(300);
  await page.evaluate(() => { for (const f of state.floors) for (const it of f.items) { state.selectedId = it.id; renderProps(); } renderTotals(); rebuildFloorTabs(); }); await page.waitForTimeout(300);
  const pwned = await page.evaluate(() => ({ pwned: window.__pwned || null, notice: $('#notice-modal').classList.contains('show'), kept: state.floors[0].items.map(i => i.id), floorName: state.floors[1].name }));
  rec('sec.xss-via-loaded-json', !pwned.pwned && pwned.notice && pwned.kept.join() === 'i2', pwned);
  await page.keyboard.press('Escape');

  /* ---------- 12. Corrupt / unknown-type autosave is repaired, not fatal ---------- */
  await page.evaluate(() => localStorage.setItem('contain3r-autosave', JSON.stringify({ version: 2, nextId: 3, floors: [{ name: 'G', elevation: 0, items: [{ id: 'i1', kind: 'container', type: '45hc', x: 0, y: 0 }, { id: 'i2', kind: 'container', type: '20hc', x: 0, y: 20 }] }] })));
  page._errors = []; await page.reload(); await page.waitForTimeout(400);
  const rep = await page.evaluate(() => ({ notice: $('#notice-modal').classList.contains('show'), title: $('#notice-title').textContent, items: state.floors[0].items.map(i => i.id), backups: Object.keys(localStorage).filter(k => k.startsWith('contain3r-autosave-backup-')).length }));
  rec('bug.unknown-type-autosave-bricks-app', page._errors.length === 0 && rep.notice && rep.items.join() === 'i2' && rep.backups >= 1, { errors: page._errors, ...rep });
  // completely unreadable autosave → empty project + notice
  await page.evaluate(() => localStorage.setItem('contain3r-autosave', '{not json'));
  page._errors = []; await page.reload(); await page.waitForTimeout(300);
  const rep2 = await page.evaluate(() => ({ notice: $('#notice-modal').classList.contains('show'), items: state.floors[0].items.length, download: !$('#notice-download').hidden }));
  rec('sec.unreadable-autosave-recovers', page._errors.length === 0 && rep2.notice && rep2.items === 0 && rep2.download, { errors: page._errors, ...rep2 });
  // original Oasis autosave key is migrated
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('oasis-layout-autosave', JSON.stringify({ version: 2, nextId: 5, floors: [{ name: 'Mine', items: [{ id: 'i4', kind: 'container', type: '40std', x: 0, y: 0 }] }] })); });
  await page.reload(); await page.waitForTimeout(300);
  const mig = await page.evaluate(() => ({ name: state.floors[0].name, ids: state.floors[0].items.map(i => i.id), newKey: !!localStorage.getItem('contain3r-autosave') }));
  rec('compat.legacy-autosave-migrated', mig.name === 'Mine' && mig.ids.join() === 'i4' && mig.newKey, mig);
  await page.evaluate(() => localStorage.clear());
  await ctx.close();

  /* ---------- 13. Scale tests ---------- */
  const scale = [];
  for (const N of SCALE_SIZES) {
    const { ctx: c3, page: p3 } = await newPage(browser);
    await p3.goto(URL); await p3.waitForTimeout(200);
    const r = await p3.evaluate(async (N) => {
      const f = state.floors[0]; f.items = [];
      const cols = Math.ceil(Math.sqrt(N));
      for (let i = 0; i < N; i++) { const id = genId(); f.items.push({ id, kind: 'container', type: '40hc', x: (i % cols) * 42, y: Math.floor(i / cols) * 10, rotation: 0 });
        f.items.push({ id: genId(), kind: 'opening', type: 'window', parentId: id, side: 'N', positionFt: 10 }); f.items.push({ id: genId(), kind: 'opening', type: 'door', parentId: id, side: 'S', positionFt: 20 }); }
      const t = fn => { const a = performance.now(); fn(); return +(performance.now() - a).toFixed(1); };
      fitToScreen();
      const out = { N };
      out.render2D_ms = t(() => render2D());
      out.svgNodes = svg.querySelectorAll('*').length;
      out.totals_ms = t(() => renderTotals());
      out.pushHistory_ms = t(() => pushHistory());
      out.autosaveKB = Math.round(localStorage.getItem('contain3r-autosave').length / 1024);
      out.historyMB_est = +((undoStack.reduce((a, h) => a + h.key.length, 0) * 50 / Math.max(1, undoStack.length)) / 1048576).toFixed(1);
      switchView('3d'); await new Promise(r => setTimeout(r, 100));
      out.update3D_ms = t(() => update3D());
      out.meshes = (() => { let n = 0; current3D.scene.traverse(o => { if (o.isMesh) n++; }); return n; })();
      const fr = performance.now(); for (let i = 0; i < 10; i++) current3D.renderer.render(current3D.scene, current3D.camera); out.frame3D_ms = +((performance.now() - fr) / 10).toFixed(1);
      out.drawCalls = current3D.renderer.info.render.calls;
      out.cameraDistFt = Math.round(current3D.camera.position.distanceTo(current3D.ctl.getTarget()));
      out.cameraFarFt = Math.round(current3D.camera.far); // scene beyond far plane renders blank
      out.layoutExtentFt = Math.ceil(Math.sqrt(N)) * 42;
      switchView('2d');
      // simulated drag: 20 moves of one container => 20 full render2D rebuilds
      out.dragFrame_ms = +(t(() => { for (let i = 0; i < 20; i++) render2D(); }) / 20).toFixed(1);
      return out;
    }, N);
    scale.push(r); rec(`scale.${N}`, null, r);
    if (N === 100) { await p3.evaluate(() => switchView('3d')); await p3.waitForTimeout(300); await p3.screenshot({ path: `${OUT}/03-100-containers-3d.png` }); await p3.evaluate(() => { switchView('2d'); fitToScreen(); }); await p3.screenshot({ path: `${OUT}/04-100-containers-2d.png` }); }
    await c3.close();
  }
  fs.writeFileSync(`${OUT}/scale.json`, JSON.stringify(scale, null, 2));
  const big = scale.filter(s => s.N >= 250);
  if (big.length) rec('bug.3d-blank-large-layouts', big.every(s => s.drawCalls > 0 && s.cameraFarFt > s.cameraDistFt + s.layoutExtentFt / 2), big.map(s => ({ N: s.N, drawCalls: s.drawCalls, cameraDistFt: s.cameraDistFt, cameraFarFt: s.cameraFarFt })));

  /* ---------- 14. Grid line count must not grow with pan distance ---------- */
  { const { ctx: c4, page: p4 } = await newPage(browser); await p4.goto(URL); await p4.waitForTimeout(200);
    const g = await p4.evaluate(() => { const o = {}; for (const pan of [0, 2000, 20000]) { state.pan.x = pan; render2D(); o['pan' + pan] = gridGroup.childNodes.length; } return o; });
    rec('perf.grid-lines-grow-with-pan', g.pan20000 <= g.pan0 * 1.1, g);
    const z = await p4.evaluate(() => { for (let i = 0; i < 100; i++) $('#zoom-out').click(); return state.scale; });
    rec('info.min-zoom', null, `min 2D scale ${z} px/ft => a 1600px canvas spans ~${Math.round(1600 / z)} ft`);
    await c4.close(); }

  /* ---------- 15. Mobile viewport: canvas visible, drawers work, touch pan ---------- */
  { const { ctx: c5, page: p5 } = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true }); await p5.goto(URL); await p5.waitForTimeout(300);
    const w = await p5.evaluate(() => ({ mainWidth: Math.round($('.main').getBoundingClientRect().width), docWidth: document.documentElement.scrollWidth }));
    await p5.screenshot({ path: `${OUT}/05-mobile.png` });
    await p5.click('#btn-toggle-left'); await p5.waitForTimeout(300);
    const leftOpen = await p5.evaluate(() => Math.round($('#left-panel').getBoundingClientRect().left) >= 0);
    await p5.screenshot({ path: `${OUT}/06-mobile-library.png` });
    await p5.click('#drawer-scrim', { position: { x: 370, y: 400 } }); await p5.waitForTimeout(300);
    const leftClosed = await p5.evaluate(() => $('#left-panel').getBoundingClientRect().right <= 0);
    // one-finger pan on empty canvas (synthetic touch pointer events)
    const pan = await p5.evaluate(() => { const r = svg.getBoundingClientRect(); const x = r.left + 20, y = r.bottom - 120; const before = { ...state.pan }; const ev = (t, dx) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: x + dx, clientY: y, bubbles: true, button: 0 })); ev('pointerdown', 0); ev('pointermove', 60); ev('pointerup', 60); return { dx: state.pan.x - before.x }; });
    rec('ui.mobile-layout', w.mainWidth > 300 && w.docWidth <= 390 && leftOpen && leftClosed && Math.abs(pan.dx - 60) < 1, { ...w, leftOpen, leftClosed, touchPanDx: pan.dx }); await c5.close(); }

  /* ---------- 16. Overlaps are detected and not double counted ---------- */
  { const { ctx: c6, page: p6 } = await newPage(browser); await p6.goto(URL); await p6.waitForTimeout(200);
    const o = await p6.evaluate(() => { const f = state.floors[0]; f.items = [{ id: 'a', kind: 'container', type: '40hc', x: 0, y: 0, rotation: 0 }, { id: 'b', kind: 'container', type: '40hc', x: 0, y: 0, rotation: 0 }]; refresh(); return { sqft: $('#tot-sqft').textContent, warning: $('#design-warnings').innerText, highlighted: svg.querySelectorAll('.svg-container.overlap').length }; });
    rec('bug.overlap-not-detected', o.sqft === '320' && /overlapping/.test(o.warning) && o.highlighted === 2, o); await c6.close(); }

  await browser.close(); server.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const f = results.filter(r => r.pass === false).length, p = results.filter(r => r.pass === true).length;
  console.log(`\nSUMMARY: ${p} pass, ${f} fail, ${results.length - p - f} info`);
  process.exitCode = f ? 1 : 0;
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
