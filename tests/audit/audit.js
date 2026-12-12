// Contain3r Phase 1 audit harness — drives the real index.html in headless Chromium.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = process.env.AUDIT_OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const rec = (id, pass, detail) => { results.push({ id, pass, detail }); console.log(`${pass === true ? 'PASS' : pass === false ? 'FAIL' : 'INFO'} ${id} :: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
});

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1600, height: 1000 }, acceptDownloads: true });
  // Offline except our local server: block Google Fonts etc.
  await ctx.route('**/*', r => r.request().url().startsWith('http://127.0.0.1') || r.request().url().startsWith('file:') ? r.continue() : r.abort());
  const page = await ctx.newPage();
  page._errors = []; page._console = [];
  page.on('pageerror', e => page._errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page._console.push(m.text()); });
  page.on('dialog', d => d.accept(opts.dialogText));
  return { ctx, page };
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  /* ---------- 1. Load + dependencies ---------- */
  let { ctx, page } = await newPage(browser);
  await page.goto(URL); await page.waitForTimeout(400);
  const libs = await page.evaluate(() => ({ three: typeof THREE !== 'undefined' && THREE.REVISION, jspdf: !!window.jspdf, h2c: typeof html2canvas }));
  rec('load.http', page._errors.length === 0, { libs, errors: page._errors });
  await page.screenshot({ path: `${OUT}/01-default-2d.png` });

  // file:// load (README says "just open index.html")
  { const { ctx: c2, page: p2 } = await newPage(browser); await p2.goto('file://' + ROOT + '/index.html'); await p2.waitForTimeout(300);
    const t = await p2.evaluate(() => typeof THREE); rec('load.file-protocol', t !== 'undefined', `THREE=${t}; console errors=${p2._console.length}`); await c2.close(); }

  /* ---------- 2. Default totals math ---------- */
  const tot = await page.evaluate(() => ({ sqft: $('#tot-sqft').textContent, cost: $('#tot-cost').textContent, bom: [...document.querySelectorAll('#bom-list .bom-row')].map(r => r.innerText.replace(/\s+/g, ' ')) }));
  // expected: 40hc 6500 + 20hc 4200; openings 1900+900+500+800; deck 38*8*35; finish 480*80
  const expected = 6500 + 4200 + (1900 + 900 + 500 + 800) + 38 * 8 * 35 + 480 * 80;
  rec('calc.default-total', tot.cost === '$' + expected.toLocaleString(), { got: tot.cost, expected, bom: tot.bom, sqft: tot.sqft });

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
    const f = state.floors[0]; const c = f.items.find(i => i.kind === 'container'); state.selectedId = c.id; const out = {};
    const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: k === 'z' || k === 'y' }));
    key('r'); out.rot = c.rotation; const n0 = f.items.length; key('d'); out.dup = state.floors[0].items.length - n0;
    key('Delete'); out.afterDel = state.floors[0].items.length - n0;
    key('z'); out.afterUndo = state.floors[0].items.length - n0; key('y'); out.afterRedo = state.floors[0].items.length - n0;
    return out;
  });
  rec('ui.keyboard-edit-undo', k.rot === 90 && k.dup === 1 && k.afterDel === 0 && k.afterUndo === 1 && k.afterRedo === 0, k);

  /* ---------- 5. Click-to-select pushes history (noise) ---------- */
  const h = await page.evaluate(() => { const n = history.length; const c = state.floors[0].items.find(i => i.kind === 'container'); const g = itemsGroup.querySelector(`[data-id="${c.id}"]`); const r = g.getBoundingClientRect(); return { n, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(h.x, h.y); await page.mouse.click(h.x, h.y);
  const h2 = await page.evaluate(() => history.length);
  rec('bug.select-click-pollutes-history', h2 === h.n ? true : false, `history length ${h.n} -> ${h2} after two plain clicks (no move)`);

  /* ---------- 6. Property X edit is not undoable / not autosaved ---------- */
  const px = await page.evaluate(() => { const c = state.floors[0].items.find(i => i.kind === 'container'); state.selectedId = c.id; renderProps(); const inp = $('#prop-x'); inp.value = '123'; inp.dispatchEvent(new Event('input')); return { x: c.x, saved: JSON.parse(localStorage.getItem('oasis-layout-autosave')).floors[0].items.find(i => i.id === c.id).x }; });
  rec('bug.prop-edit-not-autosaved', px.saved === 123, px);

  /* ---------- 7. Floor elevation goes stale ---------- */
  const elev = await page.evaluate(() => {
    $('#btn-add-floor').click(); // floor 2 at ground max height (9.5 HC)
    const g = state.floors[0]; g.items.filter(i => i.kind === 'container').forEach(c => c.type = c.type.replace('hc', 'std')); // all 8.5 ft now
    renderTotals(); const maxGround = Math.max(...g.items.filter(i => i.kind === 'container').map(i => CONTAINERS[i.type].heightFt));
    return { floor2Elevation: state.floors[1].elevation, groundMaxHeight: maxGround };
  });
  rec('bug.floor-elevation-stale', elev.floor2Elevation === elev.groundMaxHeight, elev);

  /* ---------- 8. Opening position not clamped ---------- */
  const op = await page.evaluate(() => { state.currentFloor = 0; const c = state.floors[0].items.find(i => i.kind === 'container' && i.type.startsWith('40')) || state.floors[0].items.find(i => i.kind === 'container'); const o = { id: genId(), kind: 'opening', type: 'picWindow', parentId: c.id, side: 'E', positionFt: 30 }; state.floors[0].items.push(o); renderTotals(); return { sideLen: CONTAINERS[c.type].widthFt, pos: o.positionFt, counted: $('#tot-openings').textContent }; });
  rec('bug.opening-off-wall-accepted', op.pos <= op.sideLen, op);

  /* ---------- 9. 3D view, sync, memory leak ---------- */
  await page.evaluate(() => { state.floors = JSON.parse(JSON.stringify(history[0].floors)); ensureFloorElevations(); state.currentFloor = 0; rebuildFloorTabs(); render2D(); renderTotals(); });
  await page.click('#view-3d'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/02-default-3d.png` });
  // render between updates, as the live requestAnimationFrame loop does
  const leak = await page.evaluate(() => { const i = current3D.renderer.info.memory; const g0 = i.geometries; for (let n = 0; n < 50; n++) { update3D(); current3D.renderer.render(current3D.scene, current3D.camera); } return { before: g0, after50Updates: current3D.renderer.info.memory.geometries }; });
  rec('perf.3d-geometry-leak', leak.after50Updates <= leak.before * 1.5, leak);

  // stairs resized in 2D are not resized in 3D
  const st = await page.evaluate(() => { const it = { id: genId(), kind: 'outdoor', type: 'stairs', x: 30, y: 30, rotation: 0, widthFt: 10, lengthFt: 20 }; state.floors[0].items.push(it); update3D(); const g = current3D.itemsRoot.children[0].children.at(-1); const b = new THREE.Box3().setFromObject(g); return { model: [it.widthFt, it.lengthFt], rendered3D: [+(b.max.x - b.min.x).toFixed(2), +(b.max.z - b.min.z).toFixed(2)] }; });
  rec('bug.stairs-2d-3d-mismatch', st.model[0] === st.rendered3D[0], st);

  // rotated pitched roof: 2D honours rotation, 3D ignores it
  const rf = await page.evaluate(() => { const it = { id: genId(), kind: 'outdoor', type: 'roofPitched', x: 0, y: 0, rotation: 90, widthFt: 40, lengthFt: 10 }; state.floors[0].items.push(it); update3D(); const m = current3D.itemsRoot.children[0].children.at(-1); const b = new THREE.Box3().setFromObject(m); return { rot2D: 90, extentX3D: +(b.max.x - b.min.x).toFixed(1), extentZ3D: +(b.max.z - b.min.z).toFixed(1), expectedAfterRotation: 'X≈10, Z≈40' }; });
  rec('bug.roof-rotation-ignored-3d', rf.extentX3D < 20, rf);

  // free (unattached) openings never render in 3D
  rec('info.free-openings-not-in-3d', null, 'update3D() has no branch for openings with free:true — counted in cost, invisible in 3D (code review, lines 1626-1657)');
  await page.click('#view-2d');

  /* ---------- 10. Export PNG / PDF ---------- */
  await page.evaluate(() => { state.floors = JSON.parse(JSON.stringify(history[0].floors)); ensureFloorElevations(); render2D(); renderTotals(); });
  const [png] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#btn-export-png')]);
  await png.saveAs(`${OUT}/export.png`); rec('export.png', fs.statSync(`${OUT}/export.png`).size > 10000, `${fs.statSync(`${OUT}/export.png`).size} bytes`);
  // put the user at a non-"fit" zoom so a side effect of exportPDF() is observable
  const zoomBefore = await page.evaluate(() => { state.scale = 30; state.pan = { x: 200, y: 100 }; render2D(); return { s: state.scale, p: { ...state.pan } }; });
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#btn-export-pdf')]);
  await pdf.saveAs(`${OUT}/export.pdf`); const pdfTxt = fs.readFileSync(`${OUT}/export.pdf`, 'latin1');
  const pages = (pdfTxt.match(/\/Type \/Page[^s]/g) || []).length;
  const zoomAfter = await page.evaluate(() => ({ s: state.scale, p: { ...state.pan } }));
  rec('export.pdf', pages === 3, { pages, bytes: pdfTxt.length });
  rec('bug.pdf-export-changes-user-zoom', JSON.stringify(zoomBefore) === JSON.stringify(zoomAfter), { zoomBefore, zoomAfter });
  rec('bug.pdf-bom-omits-lines', null, 'PDF page 3 lists only containers + openings but prints the full total incl. walls/outdoor/finish allowance — items do not sum to total (code review, lines 2077-2106)');
  const multiFloorPdf = await page.evaluate(() => 'PDF exports currentFloor() plan only');
  rec('info.pdf-single-floor', null, multiFloorPdf);

  /* ---------- 11. Malicious JSON load -> XSS ---------- */
  const evil = { version: 2, nextId: 9, floors: [{ name: 'Ground', elevation: 0, items: [{ id: 'i1', kind: 'outdoor', type: 'deck', x: 0, y: 0, rotation: 0, widthFt: '"><img src=x onerror="window.__pwned=1">', lengthFt: 10 }] }] };
  fs.writeFileSync(`${OUT}/evil.json`, JSON.stringify(evil));
  await page.setInputFiles('#file-load', `${OUT}/evil.json`); await page.waitForTimeout(300);
  await page.evaluate(() => { state.selectedId = 'i1'; renderProps(); }); await page.waitForTimeout(300);
  const pwned = await page.evaluate(() => !!window.__pwned);
  rec('sec.xss-via-loaded-json', !pwned, pwned ? 'Script executed from crafted design file (widthFt injected into innerHTML)' : 'not exploitable');

  /* ---------- 12. Corrupt / unknown-type autosave bricks app ---------- */
  await page.evaluate(() => localStorage.setItem('oasis-layout-autosave', JSON.stringify({ version: 2, nextId: 3, floors: [{ name: 'G', elevation: 0, items: [{ id: 'i1', kind: 'container', type: '45hc', x: 0, y: 0 }] }] })));
  page._errors = []; await page.reload(); await page.waitForTimeout(400);
  rec('bug.unknown-type-autosave-bricks-app', page._errors.length === 0, { errors: page._errors });
  await page.evaluate(() => localStorage.clear());

  // missing elevation after load -> NaN in 3D
  await ctx.close();

  /* ---------- 13. Scale tests ---------- */
  const scale = [];
  for (const N of [10, 50, 100, 250, 500]) {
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
      out.autosaveKB = Math.round(localStorage.getItem('oasis-layout-autosave').length / 1024);
      out.historyMB_est = +((JSON.stringify(history).length * 50 / Math.max(1, history.length)) / 1048576).toFixed(1);
      switchView('3d'); await new Promise(r => setTimeout(r, 100));
      out.update3D_ms = t(() => update3D());
      out.meshes = (() => { let n = 0; current3D.scene.traverse(o => { if (o.isMesh) n++; }); return n; })();
      const fr = performance.now(); for (let i = 0; i < 10; i++) current3D.renderer.render(current3D.scene, current3D.camera); out.frame3D_ms = +((performance.now() - fr) / 10).toFixed(1);
      out.drawCalls = current3D.renderer.info.render.calls;
      out.cameraDistFt = Math.round(current3D.camera.position.distanceTo(current3D.ctl.getTarget()));
      out.cameraFarFt = current3D.camera.far; // scene beyond far plane renders blank
      // layout extent vs fixed shadow box (±80 ft) and ground (400 ft)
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

  /* ---------- 14. Grid line count grows with pan distance ---------- */
  { const { ctx: c4, page: p4 } = await newPage(browser); await p4.goto(URL); await p4.waitForTimeout(200);
    const g = await p4.evaluate(() => { const o = {}; for (const pan of [0, 2000, 20000]) { state.pan.x = pan; render2D(); o['pan' + pan] = gridGroup.childNodes.length; } return o; });
    rec('perf.grid-lines-grow-with-pan', g.pan20000 < g.pan0 * 2, g);
    /* zoom limits */
    const z = await p4.evaluate(() => { for (let i = 0; i < 100; i++) $('#zoom-out').click(); return state.scale; });
    rec('info.min-zoom', null, `min 2D scale ${z} px/ft => a 1600px canvas spans ~${Math.round(1600 / z)} ft`);
    await c4.close(); }

  /* ---------- 15. Mobile viewport ---------- */
  { const { ctx: c5, page: p5 } = await newPage(browser, { viewport: { width: 390, height: 844 } }); await p5.goto(URL); await p5.waitForTimeout(300);
    const w = await p5.evaluate(() => ({ mainWidth: Math.round($('.main').getBoundingClientRect().width), docWidth: document.documentElement.scrollWidth }));
    await p5.screenshot({ path: `${OUT}/05-mobile.png` }); rec('ui.mobile-layout', w.mainWidth > 300, w); await c5.close(); }

  /* ---------- 16. Overlap allowed / sqft double counted ---------- */
  { const { ctx: c6, page: p6 } = await newPage(browser); await p6.goto(URL); await p6.waitForTimeout(200);
    const o = await p6.evaluate(() => { const f = state.floors[0]; f.items = [{ id: 'a', kind: 'container', type: '40hc', x: 0, y: 0 }, { id: 'b', kind: 'container', type: '40hc', x: 0, y: 0 }]; renderTotals(); return $('#tot-sqft').textContent; });
    rec('bug.overlap-not-detected', o === '320', `two containers at identical position report ${o} sq ft`); await c6.close(); }

  await browser.close(); server.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const f = results.filter(r => r.pass === false).length, p = results.filter(r => r.pass === true).length;
  console.log(`\nSUMMARY: ${p} pass, ${f} fail, ${results.length - p - f} info`);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
