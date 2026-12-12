/* ==========================================================================
   CONTAIN3R — legacy 2D + 3D container home layout editor.

   Based on Oasis Container Home Studio, Copyright (c) 2025 Oasis Engineering,
   MIT License (see LICENSE). Phase 1 stabilisation: calculations, validation
   and HTML escaping come from the tested @contain3r/model bundle
   (vendor/contain3r-model.js → global Contain3rModel).
   ========================================================================== */

'use strict';

const M = Contain3rModel;
const { CONTAINERS, OPENINGS, WALLS, FURN, OUTDOOR } = M.catalog;
const { html, setHtml, ftStr, money } = M;

const AUTOSAVE_KEY = 'contain3r-autosave';
const LEGACY_AUTOSAVE_KEY = 'oasis-layout-autosave';
const BACKUP_PREFIX = 'contain3r-autosave-backup-';
const MAX_BACKUPS = 3;
const HISTORY_LIMIT = 50;
const ROTATIONS = [0, 90, 180, 270];

/* ---------------- STATE ---------------- */

function makeFloor(name, elev) {
  return { name, elevation: elev, items: [] };
}

const initialState = () => ({
  floors: [makeFloor('Ground', 0)],
  currentFloor: 0,
  selectedId: null,
  scale: 12, // px per ft (2D view zoom)
  pan: { x: 0, y: 0 },
  nextId: 1,
  allowances: M.defaultAllowances(),
});

let state = initialState();
let undoStack = []; // undo/redo entries: { key: model JSON, selectedId }
let historyIndex = -1;
let lastHistoryKey = null;
let pendingCommit = null;
let placingType = null; // {kind, type} while dragging from the palette
let ghostEl = null;
let spaceDown = false;
let overlapIds = new Set(); // containers overlapping another on the current floor

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const svg = $('#svg2d');
const main2d = $('#canvas-2d');
const main3d = $('#canvas-3d');

const SVG_NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}

function genId() {
  return 'i' + state.nextId++;
}
function currentFloor() {
  return state.floors[state.currentFloor];
}
function findItem(id, floor = currentFloor()) {
  return floor.items.find((i) => i.id === id);
}
function round2(v) {
  return Math.round(v * 100) / 100;
}

/* ---------------- MODEL NORMALISATION ----------------
   Derived values are recomputed after every change, so they can never go stale:
   level elevations (audit: stale floor elevation) and opening positions
   (audit: openings accepted off their wall). */
function normalizeModel() {
  const elevations = M.computeFloorElevations(state.floors);
  state.floors.forEach((f, i) => {
    f.elevation = elevations[i];
    const hosts = new Map();
    for (const it of f.items) if (it.kind === 'container') hosts.set(it.id, it);
    f.items = f.items.filter((it) => {
      if (it.kind !== 'opening' || it.free) return true;
      const host = hosts.get(it.parentId);
      if (!host) return false; // orphan
      it.positionFt = M.clampOpeningPosition(it.positionFt, M.sideLength(host.type, it.side), OPENINGS[it.type].widthFt);
      return true;
    });
  });
  updateOverlaps();
}

function updateOverlaps() {
  overlapIds = M.overlappingContainerIds(currentFloor()).ids;
}

/** Re-render everything that depends on the model. */
function refresh({ props = true, totals = true } = {}) {
  normalizeModel();
  render2D();
  if (props) renderProps();
  if (totals) renderTotals();
  if (current3D) update3D();
}

/* ---------------- HISTORY (UNDO/REDO) ---------------- */
function modelSnapshot() {
  return { floors: state.floors, currentFloor: state.currentFloor, nextId: state.nextId, allowances: state.allowances };
}
/** Record the current model as an undo step and autosave. No-op if nothing changed. */
function pushHistory() {
  clearTimeout(pendingCommit);
  pendingCommit = null;
  const key = JSON.stringify(modelSnapshot());
  if (key === lastHistoryKey) {
    autoSave();
    return;
  }
  lastHistoryKey = key;
  undoStack = undoStack.slice(0, historyIndex + 1);
  undoStack.push({ key, selectedId: state.selectedId });
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  historyIndex = undoStack.length - 1;
  autoSave();
}
/** For continuous edits (typing in a field): save now, group the undo step. */
function scheduleCommit() {
  autoSave();
  clearTimeout(pendingCommit);
  pendingCommit = setTimeout(pushHistory, 600);
}
function flushCommit() {
  if (pendingCommit) pushHistory();
}
function resetHistory() {
  undoStack = [];
  historyIndex = -1;
  lastHistoryKey = null;
  pushHistory();
}
function undo() {
  flushCommit();
  if (historyIndex <= 0) return toast('Nothing to undo');
  historyIndex--;
  applySnapshot(undoStack[historyIndex]);
}
function redo() {
  flushCommit();
  if (historyIndex >= undoStack.length - 1) return toast('Nothing to redo');
  historyIndex++;
  applySnapshot(undoStack[historyIndex]);
}
function applySnapshot(h) {
  const s = JSON.parse(h.key);
  state.floors = s.floors;
  state.currentFloor = Math.min(s.currentFloor, s.floors.length - 1);
  state.nextId = s.nextId;
  state.allowances = s.allowances;
  state.selectedId = h.selectedId;
  lastHistoryKey = h.key;
  rebuildFloorTabs();
  refresh();
  autoSave();
}

/* ---------------- TOASTS ---------------- */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------------- MODALS ---------------- */
function openModal(id) {
  $(id).classList.add('show');
}
function closeModals() {
  $$('.modal-bg.show').forEach((m) => m.classList.remove('show'));
}
$$('.modal-bg').forEach((bg) => {
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('[data-close]')) bg.classList.remove('show');
  });
});

let noticeDownload = null;
/** Show a notice with an optional list of import issues and optional raw-data download. */
function showNotice(title, message, issues = [], download = null) {
  $('#notice-title').textContent = title;
  const shown = issues.slice(0, 50);
  setHtml(
    $('#notice-body'),
    html`<p>${message}</p>${shown.length ? html`<div class="notice warn"><strong>${issues.length} problem${issues.length === 1 ? '' : 's'}:</strong><ul>${shown.map((i) => html`<li><code>${i.path || '(file)'}</code> — ${i.message}</li>`)}</ul>${issues.length > shown.length ? html`<p>…and ${issues.length - shown.length} more.</p>` : ''}</div>` : ''}`,
  );
  noticeDownload = download;
  $('#notice-download').hidden = !download;
  openModal('#notice-modal');
}
$('#notice-download').onclick = () => {
  if (noticeDownload) downloadText(noticeDownload.text, noticeDownload.filename);
};

/* ---------------- PALETTE INIT ---------------- */
function paletteRow(kind, type, color, label, dim) {
  const r = document.createElement('div');
  r.className = 'palette-row';
  r.dataset.kind = kind;
  r.dataset.type = type;
  setHtml(r, html`<div class="sw" style="background:${color}"></div><div class="lbl">${label}<div class="dim">${dim}</div></div>`);
  bindPaletteDrag(r);
  return r;
}

function initPalette() {
  const pc = $('#pal-containers');
  pc.replaceChildren();
  for (const k in CONTAINERS) {
    const c = CONTAINERS[k];
    const d = document.createElement('div');
    d.className = 'palette-item';
    d.dataset.kind = 'container';
    d.dataset.type = k;
    const long = c.lengthFt >= 40;
    setHtml(d, html`<div class="palette-icon" style="width:${long ? 54 : 30}px">${long ? "40'" : "20'"}</div><div>${c.label}</div><div class="sub">${c.lengthFt}×${c.widthFt}×${c.heightFt} ft</div>`);
    pc.appendChild(d);
    bindPaletteDrag(d);
  }
  const pw = $('#pal-walls');
  pw.replaceChildren();
  for (const k in WALLS) pw.appendChild(paletteRow('wall', k, WALLS[k].color, WALLS[k].label, 'drag endpoints to resize'));
  const pd = $('#pal-doors');
  const pwin = $('#pal-windows');
  pd.replaceChildren();
  pwin.replaceChildren();
  for (const k in OPENINGS) {
    const o = OPENINGS[k];
    if (o.kind === 'door') pd.appendChild(paletteRow('opening', k, o.color, o.label, `${ftStr(o.widthFt)} wide × ${ftStr(o.heightFt)}`));
    else pwin.appendChild(paletteRow('opening', k, o.color, o.label, `${ftStr(o.widthFt)} × ${ftStr(o.heightFt)}, sill ${ftStr(o.sillFt)}`));
  }
  for (const cat of ['bedroom', 'living', 'kitchen', 'dining', 'bath', 'office', 'utility']) {
    const target = document.querySelector(`[data-furn-cat="${cat}"]`);
    target.replaceChildren();
    for (const k in FURN) if (FURN[k].cat === cat) target.appendChild(paletteRow('furn', k, FURN[k].color, FURN[k].label, `${ftStr(FURN[k].widthFt)}×${ftStr(FURN[k].lengthFt)}`));
  }
  const po = $('#pal-outdoor');
  po.replaceChildren();
  for (const k in OUTDOOR) po.appendChild(paletteRow('outdoor', k, OUTDOOR[k].color, OUTDOOR[k].label, `${OUTDOOR[k].widthFt}×${OUTDOOR[k].lengthFt} ft`));
}

/* ---------------- PALETTE DRAG ---------------- */
function bindPaletteDrag(node) {
  node.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (main3d.classList.contains('active')) switchView('2d');
    placingType = { kind: node.dataset.kind, type: node.dataset.type };
    svg.classList.add('placing');
    setDrawer(null);
    createGhost();
    document.addEventListener('pointermove', onPlacingMove);
    document.addEventListener('pointerup', onPlacingUp);
  });
}

function createGhost() {
  if (ghostEl) ghostEl.remove();
  const { kind, type } = placingType;
  let proto;
  if (kind === 'container') proto = { kind, type, x: -CONTAINERS[type].lengthFt / 2, y: -CONTAINERS[type].widthFt / 2, rotation: 0 };
  else if (kind === 'wall') proto = { kind, type, x1: -4, y1: 0, x2: 4, y2: 0 };
  else if (kind === 'opening') proto = { kind, type, x: 0, y: 0, rotation: 0, free: true };
  else if (kind === 'furn') proto = { kind, type, x: -FURN[type].widthFt / 2, y: -FURN[type].lengthFt / 2, rotation: 0 };
  else if (kind === 'outdoor') proto = { kind, type, x: -OUTDOOR[type].widthFt / 2, y: -OUTDOOR[type].lengthFt / 2, rotation: 0, widthFt: OUTDOOR[type].widthFt, lengthFt: OUTDOOR[type].lengthFt };
  ghostEl = renderItemSvg(proto, true);
  ghostEl.classList.add('svg-ghost');
  const wrap = el('g');
  wrap.appendChild(ghostEl);
  ghostEl = wrap;
  ghostGroup.appendChild(ghostEl);
}

function onPlacingMove(e) {
  if (!placingType || !ghostEl) return;
  const pt = svgPoint(e.clientX, e.clientY);
  ghostEl.setAttribute('transform', `translate(${pt.x * state.scale}, ${pt.y * state.scale})`);
}

function onPlacingUp(e) {
  document.removeEventListener('pointermove', onPlacingMove);
  document.removeEventListener('pointerup', onPlacingUp);
  if (!placingType) return;
  const rect = main2d.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return cancelPlacement();
  const pt = svgPoint(e.clientX, e.clientY);
  placeItemAt(placingType.kind, placingType.type, pt.x, pt.y);
  cancelPlacement();
}

function cancelPlacement() {
  placingType = null;
  if (ghostEl) {
    ghostEl.remove();
    ghostEl = null;
  }
  svg.classList.remove('placing');
}

/* ---------------- COORD HELPERS ---------------- */
function svgPointNoSnap(clientX, clientY) {
  const rect = svg.getBoundingClientRect();
  const cx = clientX - rect.left;
  const cy = clientY - rect.top;
  return { x: (cx - rect.width / 2 - state.pan.x) / state.scale, y: (cy - rect.height / 2 - state.pan.y) / state.scale };
}
function svgPoint(clientX, clientY) {
  const p = svgPointNoSnap(clientX, clientY);
  return { x: snap(p.x), y: snap(p.y) };
}
function snap(v) {
  return Math.round(v * 2) / 2; // 0.5 ft snap
}

/* ---------------- PLACEMENT ---------------- */
function placeItemAt(kind, type, xFt, yFt) {
  const id = genId();
  const f = currentFloor();
  let item;
  if (kind === 'container') {
    const c = CONTAINERS[type];
    item = { id, kind, type, x: xFt - c.lengthFt / 2, y: yFt - c.widthFt / 2, rotation: 0 };
  } else if (kind === 'wall') {
    item = { id, kind, type, x1: xFt - 4, y1: yFt, x2: xFt + 4, y2: yFt };
  } else if (kind === 'opening') {
    const att = findNearestWallAttach(xFt, yFt);
    if (att) item = { id, kind, type, parentId: att.parentId, side: att.side, positionFt: att.pos };
    else item = { id, kind, type, x: xFt, y: yFt, rotation: 0, free: true };
  } else if (kind === 'furn') {
    const fu = FURN[type];
    item = { id, kind, type, x: xFt - fu.widthFt / 2, y: yFt - fu.lengthFt / 2, rotation: 0 };
  } else if (kind === 'outdoor') {
    const o = OUTDOOR[type];
    item = { id, kind, type, x: xFt - o.widthFt / 2, y: yFt - o.lengthFt / 2, rotation: 0, widthFt: o.widthFt, lengthFt: o.lengthFt };
  } else return;
  f.items.push(item);
  state.selectedId = id;
  refresh();
  pushHistory();
  toast(`Added ${labelOf(item)}`);
}

function labelOf(item) {
  if (item.kind === 'container') return CONTAINERS[item.type].label;
  if (item.kind === 'wall') return WALLS[item.type].label;
  if (item.kind === 'opening') return OPENINGS[item.type].label;
  if (item.kind === 'furn') return FURN[item.type].label;
  if (item.kind === 'outdoor') return OUTDOOR[item.type].label;
  return 'Item';
}

/* ---------------- WALL ATTACH ---------------- */
function containerSides(it) {
  const c = M.containerCorners(it);
  return [
    { name: 'N', a: c[0], b: c[1] },
    { name: 'E', a: c[1], b: c[2] },
    { name: 'S', a: c[2], b: c[3] },
    { name: 'W', a: c[3], b: c[0] },
  ];
}

function findNearestWallAttach(xFt, yFt) {
  let best = null;
  for (const it of currentFloor().items) {
    if (it.kind !== 'container') continue;
    for (const s of containerSides(it)) {
      const d = M.pointSegDist(xFt, yFt, s.a.x, s.a.y, s.b.x, s.b.y);
      if (d.dist < 4 && (!best || d.dist < best.dist)) best = { dist: d.dist, parentId: it.id, side: s.name, pos: d.t * Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) };
    }
  }
  return best;
}

function nearestSideOnContainer(parent, xFt, yFt) {
  let best = null;
  for (const s of containerSides(parent)) {
    const d = M.pointSegDist(xFt, yFt, s.a.x, s.a.y, s.b.x, s.b.y);
    if (!best || d.dist < best.dist) best = { side: s.name, pos: d.t * Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), dist: d.dist };
  }
  return best;
}

function containerSidePoint(parent, side, posFt) {
  const s = containerSides(parent).find((x) => x.name === side);
  const sideLen = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  const t = posFt / sideLen;
  return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, ax: s.a, bx: s.b, sideLen };
}

/* ---------------- 2D RENDER ---------------- */
let svgRootGroup, gridGroup, itemsGroup, ghostGroup, dimGroup;

function setupSvg() {
  svg.replaceChildren();
  svgRootGroup = el('g', { id: 'root' });
  svg.appendChild(svgRootGroup);
  gridGroup = el('g', { id: 'grid' });
  itemsGroup = el('g', { id: 'items' });
  dimGroup = el('g', { id: 'dims', 'pointer-events': 'none' });
  ghostGroup = el('g', { id: 'ghost', 'pointer-events': 'none' });
  svgRootGroup.append(gridGroup, itemsGroup, dimGroup, ghostGroup);
}

function applyRootTransform() {
  const rect = svg.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${Math.max(1, rect.width)} ${Math.max(1, rect.height)}`);
  svgRootGroup.setAttribute('transform', `translate(${rect.width / 2 + state.pan.x}, ${rect.height / 2 + state.pan.y})`);
}

const DRAW_ORDER = [
  (it) => it.kind === 'outdoor' && (it.type === 'deck' || it.type === 'patio'),
  (it) => it.kind === 'container',
  (it) => it.kind === 'wall',
  (it) => it.kind === 'opening',
  (it) => it.kind === 'furn',
  (it) => it.kind === 'outdoor' && it.type === 'stairs',
  (it) => it.kind === 'outdoor' && (it.type === 'roofFlat' || it.type === 'roofPitched'),
];

function render2D() {
  if (!svgRootGroup) setupSvg();
  applyRootTransform();
  gridGroup.replaceChildren();
  itemsGroup.replaceChildren();
  dimGroup.replaceChildren();
  drawGrid();
  const items = currentFloor().items;
  const frag = document.createDocumentFragment();
  for (const pred of DRAW_ORDER) for (const it of items) if (pred(it)) frag.appendChild(renderItemSvg(it));
  itemsGroup.appendChild(frag);
  const sel = items.find((i) => i.id === state.selectedId);
  if (sel && sel.kind === 'container') drawDimensions(sel);
  updateScaleBar();
  $('#zoom-pct').textContent = Math.round((state.scale / 12) * 100) + '%';
}

/** Grid covers exactly the visible area (audit: line count used to grow with pan distance). */
function drawGrid() {
  const rect = svg.getBoundingClientRect();
  const px = state.scale;
  const minX = Math.floor((-rect.width / 2 - state.pan.x) / px) - 1;
  const maxX = Math.ceil((rect.width / 2 - state.pan.x) / px) + 1;
  const minY = Math.floor((-rect.height / 2 - state.pan.y) / px) - 1;
  const maxY = Math.ceil((rect.height / 2 - state.pan.y) / px) + 1;
  const majorEvery = px < 10 ? 10 : 5;
  const step = px < 6 ? 5 : 1; // skip minor lines when zoomed far out
  const frag = document.createDocumentFragment();
  const first = (v) => Math.ceil(v / step) * step;
  for (let i = first(minX); i <= maxX; i += step) frag.appendChild(el('line', { x1: i * px, y1: minY * px, x2: i * px, y2: maxY * px, class: i % majorEvery === 0 ? 'svg-grid-major' : 'svg-grid-minor' }));
  for (let i = first(minY); i <= maxY; i += step) frag.appendChild(el('line', { x1: minX * px, y1: i * px, x2: maxX * px, y2: i * px, class: i % majorEvery === 0 ? 'svg-grid-major' : 'svg-grid-minor' }));
  frag.appendChild(el('line', { x1: minX * px, y1: 0, x2: maxX * px, y2: 0, class: 'svg-axis' }));
  frag.appendChild(el('line', { x1: 0, y1: minY * px, x2: 0, y2: maxY * px, class: 'svg-axis' }));
  gridGroup.appendChild(frag);
}

function renderItemSvg(it, isGhost = false) {
  const px = state.scale;
  const g = el('g');
  if (it.id) g.dataset.id = it.id;
  const selected = !isGhost && it.id === state.selectedId;

  if (it.kind === 'container') {
    const c = CONTAINERS[it.type];
    const w = c.lengthFt * px;
    const h = c.widthFt * px;
    g.setAttribute('transform', `translate(${it.x * px + w / 2}, ${it.y * px + h / 2}) rotate(${it.rotation || 0})`);
    const cls = 'svg-container' + (selected ? ' selected' : '') + (overlapIds.has(it.id) ? ' overlap' : '');
    g.appendChild(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 4, class: cls }));
    for (let i = 1; i < c.lengthFt; i += 2) g.appendChild(el('line', { x1: -w / 2 + i * px, y1: -h / 2, x2: -w / 2 + i * px, y2: h / 2, stroke: 'rgba(30,64,175,.18)', 'stroke-width': 1 }));
    const label = el('text', { x: 0, y: 5, class: 'svg-container-label' });
    label.textContent = `${c.label} · ${c.lengthFt * c.widthFt} sf`;
    g.appendChild(label);
  } else if (it.kind === 'wall') {
    const w = WALLS[it.type];
    g.appendChild(el('line', { x1: it.x1 * px, y1: it.y1 * px, x2: it.x2 * px, y2: it.y2 * px, class: 'svg-wall' + (selected ? ' selected' : ''), style: `stroke-width:${Math.max(4, w.thicknessFt * px)}` }));
  } else if (it.kind === 'opening') {
    const o = OPENINGS[it.type];
    let cx, cy, angle;
    if (it.parentId) {
      const parent = findItem(it.parentId);
      if (!parent) return g;
      const sp = containerSidePoint(parent, it.side, it.positionFt);
      cx = sp.x * px;
      cy = sp.y * px;
      angle = (Math.atan2(sp.bx.y - sp.ax.y, sp.bx.x - sp.ax.x) * 180) / Math.PI;
    } else {
      cx = it.x * px;
      cy = it.y * px;
      angle = it.rotation || 0;
    }
    g.setAttribute('transform', `translate(${cx},${cy}) rotate(${angle})`);
    const w = o.widthFt * px;
    const rect = el('rect', { x: -w / 2, y: -4, width: w, height: 8, rx: 1, class: o.kind === 'door' ? 'svg-door' : 'svg-window' });
    if (selected) {
      rect.setAttribute('stroke', '#ef4444');
      rect.setAttribute('stroke-width', '3');
    }
    g.appendChild(rect);
    if (o.kind === 'door') g.appendChild(el('path', { d: `M ${-w / 2} 0 A ${w} ${w} 0 0 1 ${-w / 2 + w * 0.7} ${w * 0.7}`, fill: 'none', stroke: '#f59e0b', 'stroke-width': 1, 'stroke-dasharray': '2 2' }));
  } else if (it.kind === 'furn') {
    const f = FURN[it.type];
    const w = f.widthFt * px;
    const h = f.lengthFt * px;
    g.setAttribute('transform', `translate(${it.x * px + w / 2}, ${it.y * px + h / 2}) rotate(${it.rotation || 0})`);
    g.appendChild(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 3, class: 'svg-furn' + (selected ? ' selected' : ''), fill: f.color, stroke: '#1f2937' }));
    if (w > 30 && h > 18) {
      const lbl = el('text', { x: 0, y: 4, class: 'svg-furn-label' });
      lbl.textContent = f.label;
      g.appendChild(lbl);
    }
  } else if (it.kind === 'outdoor') {
    const o = OUTDOOR[it.type];
    const wFt = it.widthFt || o.widthFt;
    const lFt = it.lengthFt || o.lengthFt;
    const w = wFt * px;
    const h = lFt * px;
    g.setAttribute('transform', `translate(${it.x * px + w / 2}, ${it.y * px + h / 2}) rotate(${it.rotation || 0})`);
    if (o.kind === 'deck') {
      g.appendChild(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 3, class: 'svg-deck' + (selected ? ' selected' : '') }));
      for (let i = 2; i < wFt; i += 2) g.appendChild(el('line', { x1: -w / 2 + i * px, y1: -h / 2, x2: -w / 2 + i * px, y2: h / 2, stroke: 'rgba(120,53,15,.4)', 'stroke-width': 1 }));
      const lbl = el('text', { x: 0, y: 4, class: 'svg-furn-label' });
      lbl.textContent = o.label;
      g.appendChild(lbl);
    } else if (o.kind === 'stairs') {
      g.appendChild(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 1, class: 'svg-stairs' + (selected ? ' selected' : '') }));
      const steps = 8;
      for (let i = 1; i < steps; i++) g.appendChild(el('line', { x1: -w / 2, y1: -h / 2 + (h / steps) * i, x2: w / 2, y2: -h / 2 + (h / steps) * i, stroke: '#44403c', 'stroke-width': 1 }));
    } else {
      const r = el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 3, class: 'svg-roof' });
      if (selected) r.setAttribute('stroke', '#ef4444');
      g.appendChild(r);
      const lbl = el('text', { x: 0, y: 4, class: 'svg-furn-label' });
      lbl.textContent = o.label + ' (overhead)';
      g.appendChild(lbl);
    }
  }
  if (!isGhost) bindItemPointer(g, it);
  return g;
}

function drawDimensions(it) {
  const px = state.scale;
  const c = CONTAINERS[it.type];
  const corners = M.containerCorners(it);
  const dimOffset = 14;
  const drawDim = (a, b, label) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = ((-dy / len) * dimOffset) / px;
    const ny = ((dx / len) * dimOffset) / px;
    const x1 = a.x + nx, y1 = a.y + ny, x2 = b.x + nx, y2 = b.y + ny;
    dimGroup.appendChild(el('line', { x1: x1 * px, y1: y1 * px, x2: x2 * px, y2: y2 * px, class: 'svg-dim-line' }));
    dimGroup.appendChild(el('line', { x1: a.x * px, y1: a.y * px, x2: x1 * px, y2: y1 * px, class: 'svg-dim-line' }));
    dimGroup.appendChild(el('line', { x1: b.x * px, y1: b.y * px, x2: x2 * px, y2: y2 * px, class: 'svg-dim-line' }));
    const t = el('text', { x: ((x1 + x2) / 2) * px, y: ((y1 + y2) / 2) * px - 2, class: 'svg-dim' });
    t.textContent = label;
    dimGroup.appendChild(t);
  };
  drawDim(corners[0], corners[1], ftStr(c.lengthFt));
  drawDim(corners[1], corners[2], ftStr(c.widthFt));
}

function updateScaleBar() {
  let ft = 5;
  if (state.scale < 3.5) ft = 50;
  else if (state.scale < 8) ft = 20;
  else if (state.scale < 14) ft = 10;
  $('#scale-bar-line').style.width = ft * state.scale + 'px';
  $('#scale-bar-text').textContent = ft + ' ft';
}

/* ---------------- ITEM POINTER (select / drag) ---------------- */
function bindItemPointer(g, it) {
  g.style.cursor = 'move';
  g.addEventListener('pointerdown', (e) => {
    // let the canvas handle panning / pinching
    if (spaceDown || e.button === 1 || activePointers.size > 0) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    flushCommit();
    const selectionChanged = state.selectedId !== it.id;
    state.selectedId = it.id;
    render2D();
    renderProps();
    if (current3D && selectionChanged) update3D();
    const start = svgPointNoSnap(e.clientX, e.clientY);
    const orig = JSON.parse(JSON.stringify(it));
    let moved = false;
    const onMove = (ev) => {
      const p = svgPointNoSnap(ev.clientX, ev.clientY);
      const dxFt = snap(p.x - start.x);
      const dyFt = snap(p.y - start.y);
      if (it.kind === 'wall') {
        it.x1 = orig.x1 + dxFt;
        it.y1 = orig.y1 + dyFt;
        it.x2 = orig.x2 + dxFt;
        it.y2 = orig.y2 + dyFt;
      } else if (it.kind === 'opening' && it.parentId) {
        const parent = findItem(it.parentId);
        const att = parent && nearestSideOnContainer(parent, p.x, p.y);
        if (att) {
          it.side = att.side;
          it.positionFt = M.clampOpeningPosition(att.pos, M.sideLength(parent.type, att.side), OPENINGS[it.type].widthFt);
        }
      } else {
        it.x = orig.x + dxFt;
        it.y = orig.y + dyFt;
      }
      moved = JSON.stringify(it) !== JSON.stringify(orig);
      if (it.kind === 'container') updateOverlaps();
      render2D();
      renderProps();
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (!moved) return; // a plain click is a selection, not an undoable edit
      refresh();
      pushHistory();
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  });
}

/* ---------------- CANVAS: pan, pinch, deselect ---------------- */
const activePointers = new Map();
let gesture = null;

function zoomAt(newScale, clientX, clientY) {
  const rect = svg.getBoundingClientRect();
  const mx = clientX - rect.left - rect.width / 2 - state.pan.x;
  const my = clientY - rect.top - rect.height / 2 - state.pan.y;
  const old = state.scale;
  state.scale = Math.max(1, Math.min(50, newScale));
  state.pan.x -= mx * (state.scale / old - 1);
  state.pan.y -= my * (state.scale / old - 1);
}

svg.addEventListener('pointerdown', (e) => {
  if (placingType) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try {
    svg.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic events have no capture target */
  }
  if (activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    gesture = { type: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: state.scale, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, pan: { ...state.pan } };
    return;
  }
  const pan = spaceDown || e.button === 1 || e.pointerType === 'touch';
  gesture = { type: pan ? 'pan' : 'click', sx: e.clientX, sy: e.clientY, pan: { ...state.pan }, moved: false };
  if (pan) svg.classList.add('panning');
  if (e.button === 1) e.preventDefault();
});

svg.addEventListener('pointermove', (e) => {
  if (!placingType) {
    const p = svgPointNoSnap(e.clientX, e.clientY);
    $('#cursor-pos').textContent = `${p.x.toFixed(1)} ft, ${p.y.toFixed(1)} ft`;
  }
  if (!activePointers.has(e.pointerId) || !gesture) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.type === 'pinch' && activePointers.size >= 2) {
    const [a, b] = [...activePointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    state.pan = { ...gesture.pan };
    state.scale = gesture.scale;
    zoomAt((gesture.scale * dist) / gesture.dist, gesture.mid.x, gesture.mid.y);
    state.pan.x += mid.x - gesture.mid.x;
    state.pan.y += mid.y - gesture.mid.y;
    render2D();
  } else if (gesture.type === 'pan' || gesture.type === 'click') {
    const dx = e.clientX - gesture.sx;
    const dy = e.clientY - gesture.sy;
    if (Math.hypot(dx, dy) > 4) gesture.moved = true;
    if (gesture.type === 'pan') {
      state.pan.x = gesture.pan.x + dx;
      state.pan.y = gesture.pan.y + dy;
      render2D();
    }
  }
});

function endPointer(e) {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.delete(e.pointerId);
  if (gesture && !gesture.moved && gesture.type !== 'pinch' && activePointers.size === 0) {
    state.selectedId = null; // click / tap on empty canvas deselects
    render2D();
    renderProps();
    if (current3D) update3D();
  }
  if (activePointers.size === 0) {
    gesture = null;
    svg.classList.remove('panning');
  }
}
svg.addEventListener('pointerup', endPointer);
svg.addEventListener('pointercancel', endPointer);

svg.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomAt(state.scale * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY);
    render2D();
  },
  { passive: false },
);

function itemBounds(it) {
  if (it.kind === 'container') return M.containerRect(it);
  if (it.kind === 'wall') return { minX: Math.min(it.x1, it.x2), minY: Math.min(it.y1, it.y2), maxX: Math.max(it.x1, it.x2), maxY: Math.max(it.y1, it.y2) };
  if (it.kind === 'furn') return { minX: it.x, minY: it.y, maxX: it.x + FURN[it.type].widthFt, maxY: it.y + FURN[it.type].lengthFt };
  if (it.kind === 'outdoor') return { minX: it.x, minY: it.y, maxX: it.x + it.widthFt, maxY: it.y + it.lengthFt };
  if (it.kind === 'opening' && it.free) return { minX: it.x - 2, minY: it.y - 2, maxX: it.x + 2, maxY: it.y + 2 };
  return null;
}
function boundsOf(items) {
  let b = null;
  for (const it of items) {
    const r = itemBounds(it);
    if (!r) continue;
    b = b ? { minX: Math.min(b.minX, r.minX), minY: Math.min(b.minY, r.minY), maxX: Math.max(b.maxX, r.maxX), maxY: Math.max(b.maxY, r.maxY) } : { ...r };
  }
  return b;
}

function fitToScreen() {
  const b = boundsOf(currentFloor().items);
  if (!b) {
    state.scale = 12;
    state.pan = { x: 0, y: 0 };
    return render2D();
  }
  const padFt = 8;
  const rect = svg.getBoundingClientRect();
  state.scale = Math.max(1, Math.min(40, Math.min(rect.width / (b.maxX - b.minX + padFt * 2), rect.height / (b.maxY - b.minY + padFt * 2))));
  state.pan = { x: (-(b.minX + b.maxX) / 2) * state.scale, y: (-(b.minY + b.maxY) / 2) * state.scale };
  render2D();
}

$('#zoom-in').onclick = () => {
  state.scale = Math.min(50, state.scale * 1.2);
  render2D();
};
$('#zoom-out').onclick = () => {
  state.scale = Math.max(1, state.scale / 1.2);
  render2D();
};
$('#zoom-fit').onclick = fitToScreen;

/* ---------------- PROPS PANE ---------------- */
const num = (id, label, value, step, extra = '') => html`<div class="prop-row"><label for="${id}">${label}</label><input type="number" id="${id}" value="${round2(value)}" step="${step}" ${new M.SafeHtml(extra)}></div>`;
const rotSelect = (value, options) => html`<div class="prop-row"><label for="prop-rot">Rotation</label><select id="prop-rot">${options.map((r) => html`<option value="${r}" ${r === (value || 0) ? new M.SafeHtml('selected') : ''}>${r}°</option>`)}</select></div>`;
const typeSelect = (table, current, filter = () => true) =>
  html`<div class="prop-row"><label for="prop-type">Type</label><select id="prop-type">${Object.keys(table)
    .filter(filter)
    .map((k) => html`<option value="${k}" ${k === current ? new M.SafeHtml('selected') : ''}>${table[k].label}</option>`)}</select></div>`;
const allowanceNote = (key, qty = 1) => {
  const a = state.allowances[key];
  if (!a) return '';
  return html`<div class="fine">Placeholder allowance: ${money(Math.round(a.rateCents * qty))}<span class="tag ${a.source === 'user' ? 'user' : 'ph'}">${a.source === 'user' ? 'user-entered' : 'unsourced'}</span></div>`;
};

function renderProps() {
  const pane = $('#props-pane');
  const it = findItem(state.selectedId);
  if (!it) return setHtml(pane, html`<div class="no-sel">Select an item on the canvas to edit its properties.</div>`);
  const parts = [html`<div class="prop-title">${labelOf(it)}</div>`];
  if (it.kind === 'container') {
    const c = CONTAINERS[it.type];
    parts.push(typeSelect(CONTAINERS, it.type), num('prop-x', 'X (ft)', it.x, 0.5), num('prop-y', 'Y (ft)', it.y, 0.5), rotSelect(it.rotation, ROTATIONS));
    parts.push(html`<div class="fine">${c.lengthFt}' × ${c.widthFt}' × ${c.heightFt}' · ${c.lengthFt * c.widthFt} sq ft footprint (nominal)</div>`, allowanceNote(`container.${it.type}`));
    if (overlapIds.has(it.id)) parts.push(html`<div class="warn-row">Overlaps another container on this floor.</div>`);
  } else if (it.kind === 'wall') {
    const len = Math.hypot(it.x2 - it.x1, it.y2 - it.y1);
    parts.push(typeSelect(WALLS, it.type), num('prop-x1', 'X1 (ft)', it.x1, 0.5), num('prop-y1', 'Y1 (ft)', it.y1, 0.5), num('prop-x2', 'X2 (ft)', it.x2, 0.5), num('prop-y2', 'Y2 (ft)', it.y2, 0.5));
    parts.push(html`<div class="fine">Length: ${ftStr(len)}</div>`, allowanceNote(`wall.${it.type}`, len));
  } else if (it.kind === 'opening') {
    const o = OPENINGS[it.type];
    parts.push(typeSelect(OPENINGS, it.type, (k) => OPENINGS[k].kind === o.kind));
    if (it.parentId) {
      const sides = { N: 'North', E: 'East', S: 'South', W: 'West' };
      parts.push(html`<div class="prop-row"><label for="prop-side">Wall side</label><select id="prop-side">${Object.entries(sides).map(([k, v]) => html`<option value="${k}" ${k === it.side ? new M.SafeHtml('selected') : ''}>${v}</option>`)}</select></div>`);
      parts.push(num('prop-pos', 'Position (ft)', it.positionFt, 0.5, 'min="0"'));
    } else {
      parts.push(num('prop-x', 'X (ft)', it.x, 0.5), num('prop-y', 'Y (ft)', it.y, 0.5), rotSelect(it.rotation, ROTATIONS));
    }
    parts.push(html`<div class="fine">${ftStr(o.widthFt)} × ${ftStr(o.heightFt)}${o.sillFt ? html`, sill ${ftStr(o.sillFt)}` : ''}</div>`, allowanceNote(`opening.${it.type}`));
  } else if (it.kind === 'furn') {
    const f = FURN[it.type];
    parts.push(num('prop-x', 'X (ft)', it.x, 0.5), num('prop-y', 'Y (ft)', it.y, 0.5), rotSelect(it.rotation, ROTATIONS));
    parts.push(html`<div class="fine">${ftStr(f.widthFt)} × ${ftStr(f.lengthFt)} × ${ftStr(f.heightFt)} tall</div>`);
  } else if (it.kind === 'outdoor') {
    const o = OUTDOOR[it.type];
    parts.push(num('prop-x', 'X (ft)', it.x, 0.5), num('prop-y', 'Y (ft)', it.y, 0.5), num('prop-w', 'Width (ft)', it.widthFt, 1, 'min="0.5" max="2000"'), num('prop-l', 'Length (ft)', it.lengthFt, 1, 'min="0.5" max="2000"'), rotSelect(it.rotation, ROTATIONS));
    parts.push(allowanceNote(`outdoor.${it.type}`, o.unit === 'ea' ? 1 : it.widthFt * it.lengthFt));
  }
  parts.push(html`<div class="prop-actions"><button class="btn" id="prop-dup">⎘ Duplicate</button><button class="btn danger" id="prop-del">🗑 Delete</button></div>`);
  setHtml(pane, html`${parts}`);
  bindPropInputs(it);
}

function bindPropInputs(it) {
  /** live numeric edit: autosave immediately, one undo step per edit burst */
  const live = (sel, apply, { min = -1e5, max = 1e5 } = {}) => {
    const input = $(sel);
    if (!input) return;
    input.oninput = (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isFinite(v) || v < min || v > max) return; // ignore partial input like "-" or "1e"
      apply(v);
      refresh({ props: false });
      scheduleCommit();
    };
    input.onchange = () => {
      flushCommit();
      renderProps(); // show normalised value (e.g. opening clamped to its wall)
    };
  };
  const pick = (sel, apply) => {
    const s = $(sel);
    if (!s) return;
    s.onchange = (e) => {
      apply(e.target.value);
      refresh();
      pushHistory();
    };
  };
  pick('#prop-type', (v) => (it.type = v));
  pick('#prop-rot', (v) => (it.rotation = Number(v)));
  pick('#prop-side', (v) => (it.side = v));
  live('#prop-x', (v) => (it.x = v));
  live('#prop-y', (v) => (it.y = v));
  for (const k of ['x1', 'y1', 'x2', 'y2']) live('#prop-' + k, (v) => (it[k] = v));
  live('#prop-pos', (v) => (it.positionFt = v), { min: 0 });
  live('#prop-w', (v) => (it.widthFt = v), { min: 0.5, max: 2000 });
  live('#prop-l', (v) => (it.lengthFt = v), { min: 0.5, max: 2000 });
  $('#prop-dup').onclick = duplicateSelected;
  $('#prop-del').onclick = deleteSelected;
}

function deleteSelected() {
  if (!state.selectedId) return;
  const f = currentFloor();
  if (f.items.find((i) => i.id === state.selectedId && i.kind === 'container')) f.items = f.items.filter((i) => !(i.kind === 'opening' && i.parentId === state.selectedId));
  f.items = f.items.filter((i) => i.id !== state.selectedId);
  state.selectedId = null;
  refresh();
  pushHistory();
  toast('Deleted');
}

function duplicateSelected() {
  const it = findItem(state.selectedId);
  if (!it) return;
  const copy = JSON.parse(JSON.stringify(it));
  copy.id = genId();
  if (copy.x !== undefined) {
    copy.x += 2;
    copy.y += 2;
  }
  if (copy.x1 !== undefined) {
    copy.x1 += 2;
    copy.x2 += 2;
    copy.y1 += 2;
    copy.y2 += 2;
  }
  if (copy.parentId) copy.positionFt += OPENINGS[copy.type].widthFt + 1; // next to the original, clamped on refresh
  currentFloor().items.push(copy);
  state.selectedId = copy.id;
  refresh();
  pushHistory();
  toast('Duplicated');
}

function rotateSelected() {
  const it = findItem(state.selectedId);
  if (!it) return;
  if (it.kind === 'wall') {
    const mx = (it.x1 + it.x2) / 2;
    const my = (it.y1 + it.y2) / 2;
    const ox1 = it.x1 - mx, oy1 = it.y1 - my, ox2 = it.x2 - mx, oy2 = it.y2 - my;
    it.x1 = mx - oy1;
    it.y1 = my + ox1;
    it.x2 = mx - oy2;
    it.y2 = my + ox2;
  } else if (it.kind === 'opening' && it.parentId) {
    return;
  } else {
    it.rotation = ((it.rotation || 0) + 90) % 360;
  }
  refresh();
  pushHistory();
}

/* ---------------- TOTALS & ALLOWANCES ---------------- */
function renderTotals() {
  const s = M.computeAllowances(state.floors, state.allowances);
  const n = M.countItems(state.floors);
  $('#tot-sqft').textContent = Math.round(s.footprintSqFt).toLocaleString('en-US');
  $('#tot-containers').textContent = n.containers;
  $('#tot-openings').textContent = `${n.doors} / ${n.windows}`;
  $('#tot-furn').textContent = n.furniture;
  $('#tot-floors').textContent = state.floors.length;
  $('#tot-cost').textContent = money(s.totalCents);
  const userEdited = s.lines.some((l) => l.source === 'user');
  setHtml(
    $('#bom-list'),
    html`${s.categories.map((c) => html`<div class="bom-row"><span class="lbl">${c.label}</span><span>${money(c.amountCents)}</span></div>`)}${userEdited ? html`<div class="fine">Includes user-entered allowances (still not quotes).</div>` : ''}`,
  );
  const warnings = [];
  state.floors.forEach((f) => {
    const o = M.overlappingContainerIds(f);
    if (o.pairs.length) warnings.push(html`<div class="warn-row">⚠ ${o.ids.size} overlapping containers on ${f.name}. Footprint counts overlapping area once.</div>`);
  });
  setHtml($('#design-warnings'), html`${warnings}`);
}

function renderAllowanceEditor() {
  $('#allowances-disclaimer').textContent = M.ALLOWANCE_DISCLAIMER;
  const rows = M.ALLOWANCE_KEYS.map((k) => {
    const a = state.allowances[k];
    return html`<tr><td>${a.label}</td><td>per ${a.unit}</td><td class="num">$ <input type="number" min="0" step="0.01" data-key="${k}" value="${(a.rateCents / 100).toFixed(2)}" aria-label="${a.label} rate in dollars per ${a.unit}"></td><td>${a.source === 'user' ? html`<span class="tag user">user-entered</span>` : html`<span class="tag ph">unsourced placeholder</span>`}</td></tr>`;
  });
  setHtml($('#allowances-table'), html`<thead><tr><th>Item</th><th>Unit</th><th>Rate</th><th>Source</th></tr></thead><tbody>${rows}</tbody>`);
  $$('#allowances-table input').forEach((input) => {
    input.onchange = () => {
      const v = Number(input.value);
      const ok = input.value.trim() !== '' && Number.isFinite(v) && v >= 0 && v <= 1e9;
      input.classList.toggle('invalid', !ok);
      if (!ok) return;
      const a = state.allowances[input.dataset.key];
      a.rateCents = Math.round(v * 100);
      a.source = 'user';
      a.updatedAt = new Date().toISOString();
      renderTotals();
      renderProps();
      pushHistory();
      renderAllowanceEditor();
    };
  });
}
$('#btn-edit-allowances').onclick = () => {
  renderAllowanceEditor();
  openModal('#allowances-modal');
};
$('#allowances-reset').onclick = () => {
  if (!confirm('Reset every allowance to the original unsourced placeholder rates?')) return;
  state.allowances = M.defaultAllowances();
  renderTotals();
  renderProps();
  pushHistory();
  renderAllowanceEditor();
};

/* ---------------- FLOORS ---------------- */
function rebuildFloorTabs() {
  const ft = $('#floor-tabs');
  ft.replaceChildren();
  state.floors.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = i === state.currentFloor ? 'active' : '';
    b.textContent = f.name;
    b.onclick = () => {
      if (i === state.currentFloor) {
        const newName = prompt('Rename floor (Cancel to keep):', f.name);
        if (newName && newName.trim()) {
          f.name = newName.trim().slice(0, M.LIMITS.maxNameLength);
          pushHistory();
          rebuildFloorTabs();
          renderTotals();
        }
        return;
      }
      state.currentFloor = i;
      state.selectedId = null;
      rebuildFloorTabs();
      refresh();
    };
    b.title = i === state.currentFloor ? 'Click to rename' : `Switch to ${f.name}`;
    if (state.floors.length > 1 && i !== 0) {
      b.oncontextmenu = (e) => {
        e.preventDefault();
        if (!confirm(`Delete "${f.name}" and all its items?`)) return;
        state.floors.splice(i, 1);
        if (state.currentFloor >= state.floors.length) state.currentFloor = state.floors.length - 1;
        state.selectedId = null;
        rebuildFloorTabs();
        refresh();
        pushHistory();
      };
    }
    ft.appendChild(b);
  });
}
$('#btn-add-floor').onclick = () => {
  const n = state.floors.length;
  if (n >= M.LIMITS.maxFloors) return toast(`At most ${M.LIMITS.maxFloors} floors`);
  const name = n === 1 ? '2nd Floor' : n === 2 ? '3rd Floor' : `Floor ${n + 1}`;
  state.floors.push(makeFloor(name, 0));
  state.currentFloor = state.floors.length - 1;
  state.selectedId = null;
  rebuildFloorTabs();
  refresh();
  pushHistory();
  toast('Added ' + name);
};
$('#btn-clear').onclick = () => {
  if (!confirm('Clear all items on this floor?')) return;
  currentFloor().items = [];
  state.selectedId = null;
  refresh();
  pushHistory();
};

/* ---------------- KEYS ---------------- */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModals();
    setDrawer(null);
    cancelPlacement();
    if (state.selectedId) {
      state.selectedId = null;
      refresh({ totals: false });
    }
    return;
  }
  if (document.querySelector('.modal-bg.show')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod) {
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      redo();
    } else if (k === 's') {
      e.preventDefault();
      saveDesign();
    }
    return; // leave other browser shortcuts (Ctrl+R, Ctrl+D…) alone
  }
  if (e.key === ' ') {
    spaceDown = true;
    svg.style.cursor = 'grab';
    e.preventDefault();
  }
  if (e.key === 'r' || e.key === 'R') rotateSelected();
  if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
  if (e.key === 'd' || e.key === 'D') duplicateSelected();
  if (e.key === '1') switchView('2d');
  if (e.key === '2') switchView('3d');
  if (e.key === '?') openModal('#help-modal');
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') {
    spaceDown = false;
    svg.style.cursor = '';
  }
});

/* ---------------- VIEW SWITCH ---------------- */
let current3D = null;
let firstShown3D = false;
function switchView(v) {
  if (v === '2d') {
    main2d.classList.add('active');
    main3d.classList.remove('active');
    $('#view-2d').classList.add('active');
    $('#view-3d').classList.remove('active');
    render2D();
  } else {
    main2d.classList.remove('active');
    main3d.classList.add('active');
    $('#view-3d').classList.add('active');
    $('#view-2d').classList.remove('active');
    if (!current3D) init3D();
    if (!current3D) return;
    resize3D();
    update3D();
    if (!firstShown3D) {
      fit3D();
      firstShown3D = true;
    }
  }
}

function sceneBounds() {
  let b = null;
  for (const fl of state.floors) {
    const r = boundsOf(fl.items);
    if (r) b = b ? { minX: Math.min(b.minX, r.minX), minY: Math.min(b.minY, r.minY), maxX: Math.max(b.maxX, r.maxX), maxY: Math.max(b.maxY, r.maxY) } : r;
  }
  return b;
}

function fit3D() {
  if (!current3D) return;
  const b = sceneBounds();
  if (!b) return;
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  current3D.ctl.getTarget().set((b.minX + b.maxX) / 2, 5, (b.minY + b.maxY) / 2);
  current3D.ctl.setRadius(Math.max(40, size * 1.5));
}
$('#view-2d').onclick = () => switchView('2d');
$('#view-3d').onclick = () => switchView('3d');

/* ====================== 3D VIEWER (THREE.JS) ====================== */
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

function init3D() {
  if (typeof THREE === 'undefined' || !webglAvailable()) {
    const msg = document.createElement('div');
    msg.className = 'view3d-error';
    msg.textContent = typeof THREE === 'undefined' ? '3D engine failed to load.' : 'This browser or device does not support WebGL, so the 3D view is unavailable.';
    main3d.appendChild(msg);
    return;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1224);
  scene.fog = new THREE.Fog(0x0a1224, 200, 600);

  const rect = main3d.getBoundingClientRect();
  const camera = new THREE.PerspectiveCamera(50, rect.width / Math.max(1, rect.height), 0.5, 1000);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(rect.width, rect.height);
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  main3d.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const sun = new THREE.DirectionalLight(0xfff3d6, 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  scene.add(sun);
  scene.add(sun.target);
  scene.add(new THREE.HemisphereLight(0x87ceeb, 0x6b4423, 0.35));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x4a5d3a }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(200, 100, 0x395540, 0x2d4030);
  grid.position.y = 0.01;
  scene.add(grid);

  const itemsRoot = new THREE.Group();
  scene.add(itemsRoot);
  const ctl = setupOrbit(camera, renderer.domElement);
  current3D = { scene, camera, renderer, itemsRoot, ctl, sun, ground, grid };
  window.addEventListener('resize', resize3D);
  animate3D();
}

/** Scale ground, grid, shadows, fog and clipping to the design (audit: blank 3D view past ~250 containers). */
function updateSceneBounds() {
  const { camera, sun, ground, grid, scene, ctl } = current3D;
  const b = sceneBounds() || { minX: -50, minY: -50, maxX: 50, maxY: 50 };
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minY + b.maxY) / 2;
  const size = Math.max(100, b.maxX - b.minX, b.maxY - b.minY);
  const groundSize = Math.max(400, size * 3);
  ground.scale.set(groundSize, groundSize, 1);
  ground.position.set(cx, 0, cz);
  const gridSize = Math.max(200, Math.ceil((size * 1.5) / 10) * 10);
  grid.scale.setScalar(gridSize / 200);
  grid.position.set(cx, 0.01, cz);
  const half = size / 2 + 30;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: size * 4 + 200 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(cx + size * 0.5 + 40, size * 0.75 + 60, cz + size * 0.4 + 30);
  sun.target.position.set(cx, 0, cz);
  ctl.setMaxRadius(Math.max(400, size * 4));
  camera.far = Math.max(1000, ctl.getRadius() * 3 + size * 2);
  camera.updateProjectionMatrix();
  scene.fog.near = Math.max(200, ctl.getRadius() + size);
  scene.fog.far = scene.fog.near + Math.max(400, size * 2);
}

function resize3D() {
  if (!current3D) return;
  const rect = main3d.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  current3D.camera.aspect = rect.width / rect.height;
  current3D.camera.updateProjectionMatrix();
  current3D.renderer.setSize(rect.width, rect.height);
}

function animate3D() {
  if (!current3D) return;
  requestAnimationFrame(animate3D);
  if (main3d.classList.contains('active')) current3D.renderer.render(current3D.scene, current3D.camera);
}

function setupOrbit(camera, dom) {
  const target = new THREE.Vector3(0, 5, 0);
  let radius = 75, theta = Math.PI / 4, phi = Math.PI / 3, maxRadius = 400;
  function update() {
    camera.position.x = target.x + radius * Math.sin(phi) * Math.cos(theta);
    camera.position.z = target.z + radius * Math.sin(phi) * Math.sin(theta);
    camera.position.y = target.y + radius * Math.cos(phi);
    camera.lookAt(target);
    if (current3D && camera.far < radius * 2) {
      camera.far = radius * 3;
      camera.updateProjectionMatrix();
    }
  }
  update();
  let dragging = null;
  dom.addEventListener('pointerdown', (e) => {
    dragging = { x: e.clientX, y: e.clientY, button: e.button };
    dom.setPointerCapture(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (dragging.button === 0 || dragging.button === undefined) {
      theta -= dx * 0.005;
      phi -= dy * 0.005;
      phi = Math.max(0.1, Math.min(Math.PI / 2 - 0.05, phi));
    } else if (dragging.button === 2) {
      const right = new THREE.Vector3().crossVectors(camera.up, new THREE.Vector3().subVectors(camera.position, target)).normalize();
      const up = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(camera.position, target).normalize(), right).normalize();
      target.addScaledVector(right, dx * radius * 0.001);
      target.addScaledVector(up, dy * radius * 0.001);
    }
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    update();
  });
  dom.addEventListener('pointerup', (e) => {
    dragging = null;
    try {
      dom.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  });
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      radius *= e.deltaY < 0 ? 0.9 : 1.1;
      radius = Math.max(10, Math.min(maxRadius, radius));
      update();
    },
    { passive: false },
  );
  return {
    update,
    getTarget: () => target,
    getRadius: () => radius,
    setRadius: (r) => {
      radius = Math.min(Math.max(10, r), Math.max(maxRadius, r));
      maxRadius = Math.max(maxRadius, radius);
      update();
    },
    setMaxRadius: (r) => {
      maxRadius = r;
    },
    getState: () => ({ target: target.clone(), radius, theta, phi }),
    setState: (s) => {
      target.copy(s.target);
      radius = s.radius;
      theta = s.theta;
      phi = s.phi;
      update();
    },
  };
}

/** Free GPU memory of a removed subtree (audit: geometries were never disposed). */
function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

function update3D() {
  if (!current3D) return;
  const root = current3D.itemsRoot;
  for (const child of [...root.children]) {
    root.remove(child);
    disposeTree(child);
  }
  for (const fl of state.floors) {
    const floorRoot = new THREE.Group();
    floorRoot.position.y = fl.elevation;
    root.add(floorRoot);
    const levelH = M.levelHeightFt(fl);
    const openingsByHost = new Map();
    for (const it of fl.items) {
      if (it.kind === 'opening' && it.parentId) {
        if (!openingsByHost.has(it.parentId)) openingsByHost.set(it.parentId, []);
        openingsByHost.get(it.parentId).push(it);
      }
    }
    for (const it of fl.items) if (it.kind === 'outdoor' && OUTDOOR[it.type].kind === 'deck') addDeck3D(floorRoot, it);
    for (const it of fl.items) if (it.kind === 'container') addContainer3D(floorRoot, it, openingsByHost.get(it.id) || []);
    for (const it of fl.items) if (it.kind === 'wall') addWall3D(floorRoot, it, levelH);
    for (const it of fl.items) if (it.kind === 'opening' && it.free) addFreeOpening3D(floorRoot, it);
    for (const it of fl.items) if (it.kind === 'furn') addFurn3D(floorRoot, it);
    for (const it of fl.items) if (it.kind === 'outdoor' && OUTDOOR[it.type].kind === 'stairs') addStairs3D(floorRoot, it);
    for (const it of fl.items) if (it.kind === 'outdoor' && OUTDOOR[it.type].kind === 'roof') addRoof3D(floorRoot, it, levelH);
  }
  updateSceneBounds();
}

const colorOf = (hex) => parseInt(hex.replace('#', ''), 16);

function addContainer3D(root, it, openingsOnBox) {
  const c = CONTAINERS[it.type];
  const w = c.lengthFt, d = c.widthFt, h = c.heightFt;
  const grp = new THREE.Group();
  grp.position.x = it.x + w / 2;
  grp.position.z = it.y + d / 2;
  grp.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;

  const isSel = it.id === state.selectedId;
  const mat = new THREE.MeshLambertMaterial({ color: isSel ? 0xef4444 : overlapIds.has(it.id) ? 0xf97316 : 0xb8c5d6 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), new THREE.MeshLambertMaterial({ color: 0x9ca3af }));
  floor.position.y = 0.1;
  floor.receiveShadow = true;
  grp.add(floor);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), new THREE.MeshLambertMaterial({ color: 0x7c8694 }));
  roof.position.y = h + 0.1;
  roof.castShadow = true;
  grp.add(roof);

  const sides = [
    { name: 'N', len: w },
    { name: 'E', len: d },
    { name: 'S', len: w },
    { name: 'W', len: d },
  ];
  const wallThk = 0.33;
  for (const s of sides) {
    const openings = openingsOnBox
      .filter((o) => o.side === s.name)
      .map((o) => ({ ...OPENINGS[o.type], pos: o.positionFt }))
      .sort((a, b) => a.pos - b.pos);
    let cursor = 0;
    const segs = [];
    for (const o of openings) {
      const startFt = Math.max(cursor, o.pos - o.widthFt / 2); // never overlap the previous opening
      const endFt = Math.min(s.len, o.pos + o.widthFt / 2);
      if (endFt <= startFt) continue;
      if (startFt > cursor) segs.push({ from: cursor, to: startFt });
      const top = o.sillFt + o.heightFt;
      if (top < h) segs.push({ from: startFt, to: endFt, fromY: top, toY: h });
      if (o.sillFt > 0) segs.push({ from: startFt, to: endFt, fromY: 0, toY: o.sillFt });
      cursor = endFt;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(endFt - startFt, o.heightFt, 0.08), new THREE.MeshLambertMaterial({ color: colorOf(o.color), transparent: true, opacity: o.kind === 'window' ? 0.55 : 0.85 }));
      placeWallPiece(panel, s, (startFt + endFt) / 2, o.sillFt + o.heightFt / 2, w, d);
      grp.add(panel);
    }
    if (cursor < s.len) segs.push({ from: cursor, to: s.len });
    for (const seg of segs) {
      const segLen = seg.to - seg.from;
      const fromY = seg.fromY ?? 0;
      const toY = seg.toY ?? h;
      if (segLen <= 0.01 || toY - fromY <= 0.01) continue;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, toY - fromY, wallThk), mat);
      wall.castShadow = true;
      wall.receiveShadow = true;
      placeWallPiece(wall, s, (seg.from + seg.to) / 2, fromY + (toY - fromY) / 2, w, d);
      grp.add(wall);
    }
  }
  if (isSel) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0xef4444 }));
    line.position.y = h / 2;
    grp.add(line);
  }
  root.add(grp);
}

function placeWallPiece(mesh, side, posAlong, posUp, w, d) {
  mesh.position.y = posUp;
  if (side.name === 'N') {
    mesh.position.x = -w / 2 + posAlong;
    mesh.position.z = -d / 2;
  } else if (side.name === 'E') {
    mesh.position.x = w / 2;
    mesh.position.z = -d / 2 + posAlong;
    mesh.rotation.y = Math.PI / 2;
  } else if (side.name === 'S') {
    mesh.position.x = w / 2 - posAlong;
    mesh.position.z = d / 2;
  } else if (side.name === 'W') {
    mesh.position.x = -w / 2;
    mesh.position.z = d / 2 - posAlong;
    mesh.rotation.y = Math.PI / 2;
  }
}

function addWall3D(root, it, levelH) {
  const w = WALLS[it.type];
  const len = Math.hypot(it.x2 - it.x1, it.y2 - it.y1);
  if (len < 0.1) return;
  const height = levelH - 0.2; // floor to underside of container roof
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, height, Math.max(0.33, w.thicknessFt)), new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : 0xe5e7eb }));
  mesh.position.set((it.x1 + it.x2) / 2, 0.2 + height / 2, (it.y1 + it.y2) / 2);
  mesh.rotation.y = -Math.atan2(it.y2 - it.y1, it.x2 - it.x1);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
}

function addFreeOpening3D(root, it) {
  const o = OPENINGS[it.type];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(o.widthFt, o.heightFt, 0.15), new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : colorOf(o.color), transparent: true, opacity: 0.7 }));
  mesh.position.set(it.x, 0.2 + o.sillFt + o.heightFt / 2, it.y);
  mesh.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;
  root.add(mesh);
}

function addFurn3D(root, it) {
  const f = FURN[it.type];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(f.widthFt, f.heightFt, f.lengthFt), new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : colorOf(f.color) }));
  mesh.position.set(it.x + f.widthFt / 2, f.heightFt / 2 + 0.2, it.y + f.lengthFt / 2);
  mesh.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
}

function addDeck3D(root, it) {
  const o = OUTDOOR[it.type];
  const w = it.widthFt, d = it.lengthFt;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, o.heightFt, d), new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : colorOf(o.color) }));
  mesh.position.set(it.x + w / 2, o.heightFt / 2, it.y + d / 2);
  mesh.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  root.add(mesh);
}

/** Stairs use the item's own size (audit: resized stairs stayed 4×8 in 3D). */
function addStairs3D(root, it) {
  const w = it.widthFt, d = it.lengthFt, h = OUTDOOR.stairs.heightFt;
  const grp = new THREE.Group();
  const steps = 9;
  const stepD = d / steps, stepH = h / steps;
  const mat = new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : 0x78716c });
  for (let i = 0; i < steps; i++) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(w, stepH * (i + 1), stepD), mat);
    sm.position.set(0, (stepH * (i + 1)) / 2, -d / 2 + stepD * (i + 0.5));
    sm.castShadow = true;
    grp.add(sm);
  }
  grp.position.set(it.x + w / 2, 0, it.y + d / 2);
  grp.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;
  root.add(grp);
}

/** Roofs honour rotation and sit on the tallest container of their floor (audit: fixed 11 / 9.5 ft, rotation ignored). */
function addRoof3D(root, it, levelH) {
  const w = it.widthFt, d = it.lengthFt;
  const mat = new THREE.MeshLambertMaterial({ color: it.id === state.selectedId ? 0xef4444 : 0x57534e });
  const grp = new THREE.Group();
  let mesh;
  if (it.type === 'roofFlat') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), mat);
    mesh.position.y = 0.3;
  } else {
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(d / 2, 0);
    shape.lineTo(0, 4);
    shape.lineTo(-d / 2, 0);
    mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }), mat);
    mesh.rotation.y = Math.PI / 2; // extrusion (z) → x, so the prism spans x ∈ [0, w]
    mesh.position.x = -w / 2;
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  grp.add(mesh);
  grp.position.set(it.x + w / 2, levelH + 0.2, it.y + d / 2);
  grp.rotation.y = (-(it.rotation || 0) * Math.PI) / 180;
  root.add(grp);
}

/* ---------------- SAVE / LOAD ---------------- */
function currentDesign() {
  return { version: 3, floors: state.floors, nextId: state.nextId, allowances: state.allowances };
}
function serialize() {
  return M.serializeDesign(currentDesign());
}

function setSaveState(text, bad = false) {
  const s = $('#save-state');
  s.textContent = text;
  s.style.color = bad ? 'var(--bad)' : '';
}

function autoSave() {
  try {
    localStorage.setItem(AUTOSAVE_KEY, serialize());
    setSaveState('Auto-saved');
  } catch {
    setSaveState('Not saved: browser storage full', true);
  }
}

function backupRaw(raw) {
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(BACKUP_PREFIX)).sort();
    while (keys.length >= MAX_BACKUPS) localStorage.removeItem(keys.shift());
    const key = BACKUP_PREFIX + new Date().toISOString().replace(/[:.]/g, '-');
    localStorage.setItem(key, raw);
    return key;
  } catch {
    return null;
  }
}

function applyDesign(d) {
  state.floors = d.floors;
  state.nextId = d.nextId;
  state.allowances = d.allowances;
  state.currentFloor = 0;
  state.selectedId = null;
}

/**
 * Load the browser autosave. A damaged autosave never stops the app (audit S-2):
 * invalid items are dropped, the original text is backed up, and the user is told.
 * Returns true if a design was loaded.
 */
function loadAutoSave() {
  let raw;
  try {
    raw = localStorage.getItem(AUTOSAVE_KEY) ?? localStorage.getItem(LEGACY_AUTOSAVE_KEY);
  } catch {
    return false;
  }
  if (!raw) return false;
  const r = M.importDesign(raw);
  const download = { text: raw, filename: `contain3r-autosave-original-${new Date().toISOString().slice(0, 10)}.json` };
  if (!r.ok) {
    const key = backupRaw(raw);
    showNotice('Autosave could not be restored', `Your last autosaved design could not be read, so Contain3r started with an empty project. ${key ? `The original data was kept in browser storage (${key}).` : 'The original data could not be backed up; download it now if you need it.'}`, r.issues, download);
    return 'reset';
  }
  applyDesign(r.design);
  if (r.issues.length) {
    const key = backupRaw(raw);
    showNotice('Autosave restored with repairs', `Some saved items were invalid and were removed or corrected. ${key ? `The original data was kept in browser storage (${key}).` : ''}`, r.issues, download);
  }
  return true;
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveDesign() {
  flushCommit();
  downloadText(serialize(), `contain3r-design-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Design saved');
}

$('#btn-save').onclick = saveDesign;
$('#btn-load').onclick = () => $('#file-load').click();
$('#file-load').onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (f.size > M.LIMITS.maxBytes) return showNotice('Could not open file', `The file is larger than ${M.LIMITS.maxBytes / 1048576} MB.`);
  const reader = new FileReader();
  reader.onload = (ev) => {
    const r = M.importDesign(String(ev.target.result));
    if (!r.ok) return showNotice('Could not open file', 'This file is not a valid Contain3r or Oasis design.', r.issues);
    applyDesign(r.design);
    rebuildFloorTabs();
    refresh();
    fitToScreen();
    pushHistory();
    if (r.issues.length) showNotice('Design opened with repairs', 'Some items in the file were invalid and were removed or corrected:', r.issues);
    else toast('Design loaded');
  };
  reader.onerror = () => showNotice('Could not open file', 'The file could not be read.');
  reader.readAsText(f);
};

/* ---------------- EXPORT PNG / PDF ---------------- */
function svgExportStyles(theme) {
  const dark = theme === 'dark';
  return `
    .svg-container       { stroke:#1e40af; stroke-width:2; fill:rgba(59,130,246,${dark ? 0.18 : 0.22}); }
    .svg-container.selected { stroke:#ef4444; stroke-width:3; fill:rgba(239,68,68,${dark ? 0.22 : 0.25}); }
    .svg-container.overlap { stroke:#f97316; stroke-width:3; stroke-dasharray:6 3; fill:rgba(249,115,22,.25); }
    .svg-container-label { font-family:Inter,sans-serif; font-size:11px; font-weight:600; fill:${dark ? '#dbeafe' : '#1e3a8a'}; text-anchor:middle; }
    .svg-wall            { stroke:${dark ? '#94a3b8' : '#475569'}; stroke-width:6; stroke-linecap:round; }
    .svg-wall.selected   { stroke:#ef4444; }
    .svg-door            { stroke:#d97706; stroke-width:4; fill:rgba(245,158,11,.45); }
    .svg-window          { stroke:#0891b2; stroke-width:3; fill:rgba(6,182,212,.4); }
    .svg-furn            { stroke-width:1.5; stroke:#1f2937; }
    .svg-furn.selected   { stroke:#ef4444; stroke-width:2.5; }
    .svg-furn-label      { font-family:Inter,sans-serif; font-size:9px; fill:${dark ? '#f1f5f9' : '#0f172a'}; text-anchor:middle; font-weight:500; }
    .svg-deck            { fill:rgba(161,98,7,.5); stroke:#78350f; stroke-width:2; stroke-dasharray:4 3; }
    .svg-stairs          { fill:#78716c; stroke:#44403c; stroke-width:1.5; }
    .svg-roof            { fill:rgba(120,113,108,.25); stroke:#57534e; stroke-width:1.5; stroke-dasharray:6 4; }
    .svg-dim             { font-family:Inter,sans-serif; font-size:10px; fill:${dark ? '#94a3b8' : '#475569'}; text-anchor:middle; font-weight:500; }
    .svg-dim-line        { stroke:${dark ? '#64748b' : '#94a3b8'}; stroke-width:1; }
    .svg-grid-major      { stroke:${dark ? '#1e293b' : '#cbd5e1'}; stroke-width:1; }
    .svg-grid-minor      { stroke:${dark ? '#172033' : '#e2e8f0'}; stroke-width:0.5; }
    .svg-axis            { stroke:${dark ? '#475569' : '#94a3b8'}; stroke-width:1.5; }
  `;
}

async function svg2DToPng(theme = 'dark', scale = 2) {
  const rect = svg.getBoundingClientRect();
  const svgClone = svg.cloneNode(true);
  svgClone.setAttribute('width', rect.width);
  svgClone.setAttribute('height', rect.height);
  svgClone.setAttribute('xmlns', SVG_NS);
  const ghost = svgClone.querySelector('#ghost');
  if (ghost) ghost.remove();
  const bgColor = theme === 'dark' ? '#0a1224' : '#ffffff';
  const bg = el('rect', { x: 0, y: 0, width: rect.width, height: rect.height, fill: bgColor });
  svgClone.insertBefore(bg, svgClone.firstChild);
  const styleEl = document.createElementNS(SVG_NS, 'style');
  styleEl.textContent = svgExportStyles(theme);
  svgClone.insertBefore(styleEl, svgClone.firstChild);
  const xml = new XMLSerializer().serializeToString(svgClone);
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = () => rej(new Error('SVG load failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  });
  const cnv = document.createElement('canvas');
  cnv.width = Math.round(rect.width * scale);
  cnv.height = Math.round(rect.height * scale);
  const ctx = cnv.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, cnv.width, cnv.height);
  ctx.drawImage(img, 0, 0, cnv.width, cnv.height);
  return { dataUrl: cnv.toDataURL('image/png'), width: rect.width, height: rect.height };
}

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function exportPNG() {
  toast('Rendering PNG…');
  try {
    let dataUrl;
    if (main2d.classList.contains('active')) dataUrl = (await svg2DToPng('dark', 2)).dataUrl;
    else if (current3D) {
      current3D.renderer.render(current3D.scene, current3D.camera);
      dataUrl = current3D.renderer.domElement.toDataURL('image/png');
    } else return;
    downloadDataUrl(dataUrl, `contain3r-${new Date().toISOString().slice(0, 10)}.png`);
    toast('PNG downloaded');
  } catch (err) {
    console.error(err);
    toast('PNG export failed: ' + err.message);
  }
}
$('#btn-export-png').onclick = exportPNG;

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/**
 * PDF: one plan page per floor, a 3D page, and the allowance schedule whose lines
 * add up to its total. The user's view (zoom, pan, floor, selection, camera) is
 * restored afterwards (audit: export used to reset the zoom).
 */
async function exportPDF() {
  toast('Building PDF…');
  flushCommit();
  const saved = {
    scale: state.scale,
    pan: { ...state.pan },
    currentFloor: state.currentFloor,
    selectedId: state.selectedId,
    view: main2d.classList.contains('active') ? '2d' : '3d',
    camera: current3D ? current3D.ctl.getState() : null,
  };
  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const date = new Date().toLocaleDateString();
    let first = true;
    const page = (title) => {
      if (!first) pdf.addPage();
      first = false;
      pdf.setFillColor(15, 23, 42);
      pdf.rect(0, 0, pageW, 60, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(20);
      pdf.setFont('helvetica', 'bold');
      pdf.text(title, 30, 35);
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.text('Contain3r', 30, 50);
      pdf.text(date, pageW - 30, 50, { align: 'right' });
      pdf.setFontSize(7);
      pdf.setTextColor(110, 110, 110);
      pdf.text('Contain3r · Based on Oasis Container Home Studio, © 2025 Oasis Engineering (MIT License) · Planning information only, not engineering or permit approval.', 30, pageH - 14);
      pdf.setTextColor(0, 0, 0);
    };

    state.selectedId = null;
    switchView('2d');
    for (let i = 0; i < state.floors.length; i++) {
      state.currentFloor = i;
      normalizeModel();
      fitToScreen();
      await nextFrame();
      const img = await svg2DToPng('light', 2);
      page(`Floor Plan — ${state.floors[i].name}`);
      const ratio = img.width / img.height;
      let w = pageW - 60, h = w / ratio;
      if (h > pageH - 110) {
        h = pageH - 110;
        w = h * ratio;
      }
      pdf.addImage(img.dataUrl, 'PNG', (pageW - w) / 2, 75, w, h, undefined, 'FAST');
    }

    if (!current3D) init3D();
    if (current3D) {
      switchView('3d');
      update3D();
      fit3D();
      await nextFrame();
      current3D.renderer.render(current3D.scene, current3D.camera);
      const jpeg = current3D.renderer.domElement.toDataURL('image/jpeg', 0.9);
      page('3D View');
      const r3d = current3D.renderer.domElement.getBoundingClientRect();
      const ratio = r3d.width / r3d.height;
      let w = pageW - 60, h = w / ratio;
      if (h > pageH - 100) {
        h = pageH - 100;
        w = h * ratio;
      }
      pdf.addImage(jpeg, 'JPEG', (pageW - w) / 2, 75, w, h);
    }

    const s = M.computeAllowances(state.floors, state.allowances);
    page('Placeholder Allowances — not an estimate');
    let y = 86;
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'italic');
    for (const line of pdf.splitTextToSize(M.ALLOWANCE_DISCLAIMER + ' Structural work, foundations, engineering and code compliance are not evaluated.', pageW - 60)) {
      pdf.text(line, 30, y);
      y += 12;
    }
    y += 8;
    const cols = [30, pageW - 330, pageW - 230, pageW - 130, pageW - 30];
    const header = () => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.text('Item', cols[0], y);
      pdf.text('Quantity', cols[1], y, { align: 'right' });
      pdf.text('Rate', cols[2], y, { align: 'right' });
      pdf.text('Source', cols[3], y, { align: 'right' });
      pdf.text('Amount', cols[4], y, { align: 'right' });
      y += 6;
      pdf.setDrawColor(180);
      pdf.line(30, y, pageW - 30, y);
      y += 13;
      pdf.setFont('helvetica', 'normal');
    };
    header();
    for (const cat of s.categories) {
      const lines = s.lines.filter((l) => l.category === cat.key);
      if (!lines.length) continue;
      if (y > pageH - 60) {
        page('Placeholder Allowances (continued)');
        y = 86;
        header();
      }
      pdf.setFont('helvetica', 'bold');
      pdf.text(cat.label, cols[0], y);
      pdf.text(money(cat.amountCents, true), cols[4], y, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      y += 14;
      for (const l of lines) {
        if (y > pageH - 50) {
          page('Placeholder Allowances (continued)');
          y = 86;
          header();
        }
        pdf.text(l.label, cols[0] + 12, y);
        pdf.text(`${l.unit === 'ea' ? l.quantity : l.quantity.toFixed(1)} ${l.unit}`, cols[1], y, { align: 'right' });
        pdf.text(`${money(l.rateCents, true)}/${l.unit}`, cols[2], y, { align: 'right' });
        pdf.text(l.source === 'user' ? 'user-entered' : 'unsourced', cols[3], y, { align: 'right' });
        pdf.text(money(l.amountCents, true), cols[4], y, { align: 'right' });
        y += 13;
      }
      y += 4;
    }
    pdf.line(30, y, pageW - 30, y);
    y += 16;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text('Allowance total (unsourced)', 30, y);
    pdf.text(money(s.totalCents, true), cols[4], y, { align: 'right' });
    y += 16;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(`Container footprint: ${Math.round(s.footprintSqFt).toLocaleString('en-US')} sq ft (overlaps counted once).`, 30, y);

    pdf.save(`contain3r-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast('PDF downloaded');
  } catch (err) {
    console.error(err);
    toast('PDF export failed: ' + err.message);
  } finally {
    state.currentFloor = saved.currentFloor;
    state.selectedId = saved.selectedId;
    if (current3D && saved.camera) current3D.ctl.setState(saved.camera);
    switchView(saved.view);
    state.scale = saved.scale;
    state.pan = saved.pan;
    rebuildFloorTabs();
    refresh();
  }
}
$('#btn-export-pdf').onclick = exportPDF;

/* ---------------- HELP / ABOUT ---------------- */
$('#btn-help').onclick = () => openModal('#help-modal');
$('#btn-about').onclick = () => openModal('#about-modal');

/* ---------------- TABS ---------------- */
$$('.tabs button').forEach((b) => {
  b.onclick = () => {
    $$('.tabs button').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    $$('.tab-panel').forEach((p) => p.classList.remove('active'));
    document.querySelector(`[data-panel="${b.dataset.tab}"]`).classList.add('active');
  };
});

/* ---------------- DRAWERS (narrow screens) ---------------- */
function setDrawer(which) {
  const app = $('#app');
  app.classList.toggle('show-left', which === 'left');
  app.classList.toggle('show-right', which === 'right');
  $('#btn-toggle-left').setAttribute('aria-expanded', String(which === 'left'));
  $('#btn-toggle-right').setAttribute('aria-expanded', String(which === 'right'));
}
$('#btn-toggle-left').onclick = () => setDrawer($('#app').classList.contains('show-left') ? null : 'left');
$('#btn-toggle-right').onclick = () => setDrawer($('#app').classList.contains('show-right') ? null : 'right');
$('#drawer-scrim').onclick = () => setDrawer(null);

/* ---------------- UNDO/REDO BUTTONS ---------------- */
$('#btn-undo').onclick = undo;
$('#btn-redo').onclick = redo;

/* ---------------- INIT ---------------- */
function loadDemo() {
  const f = currentFloor();
  const id1 = genId();
  f.items.push({ id: id1, kind: 'container', type: '40hc', x: -20, y: -4, rotation: 0 });
  const id2 = genId();
  f.items.push({ id: id2, kind: 'container', type: '20hc', x: -20, y: 4, rotation: 0 });
  f.items.push({ id: genId(), kind: 'opening', type: 'slidingDoor', parentId: id1, side: 'S', positionFt: 20 });
  f.items.push({ id: genId(), kind: 'opening', type: 'largeWindow', parentId: id1, side: 'N', positionFt: 10 });
  f.items.push({ id: genId(), kind: 'opening', type: 'window', parentId: id1, side: 'N', positionFt: 30 });
  f.items.push({ id: genId(), kind: 'opening', type: 'door', parentId: id2, side: 'S', positionFt: 10 });
  f.items.push({ id: genId(), kind: 'furn', type: 'sofa', x: -18, y: -3, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'coffeeTable', x: -10, y: -2.5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'fridge', x: 0, y: -3.5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'stove', x: 3, y: -3.5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'counter', x: 6, y: -3.5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'bedQueen', x: -15, y: 5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'toilet', x: -5, y: 6, rotation: 0 });
  f.items.push({ id: genId(), kind: 'furn', type: 'shower', x: -2, y: 5, rotation: 0 });
  f.items.push({ id: genId(), kind: 'outdoor', type: 'deck', x: -18, y: -14, rotation: 0, widthFt: 38, lengthFt: 8 });
}

function init() {
  initPalette();
  setupSvg();
  const loaded = loadAutoSave();
  if (!loaded) loadDemo();
  rebuildFloorTabs();
  refresh();
  resetHistory();
  fitToScreen();
}

window.addEventListener('resize', () => render2D());
window.addEventListener('pagehide', flushCommit);
init();
