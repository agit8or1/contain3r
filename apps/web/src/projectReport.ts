/**
 * Inputs of the complete project report from the editor state: design facts (levels, containers,
 * areas), the design checks, and the drawings (a vector plan sheet per level and a 3D view) in the
 * forms each writer takes: vector sheets and a JPEG for the PDF, PNG/JPEG bytes for Word.
 */
import { CONTRACTOR_TRADES, containerLabel, contractorSummary, formatArea, formatLength, type ContainerEntity, type Design } from '@contain3r/model/v4';
import type { DocxImage, Figure, ProjectCheck, ProjectContractors, ProjectFacts } from '@contain3r/reports';
import { sheetToSvg, type Sheet } from '@contain3r/render2d';
import type { Derived } from './editor';
import { planSheets, render3DImage } from './export';
import type { PdfFigure } from './reportPdf';

export function projectFacts(doc: Design, d: Derived): ProjectFacts {
  const containers = Object.values(doc.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const types = new Map<string, number>();
  for (const c of containers) {
    // the type, not the user's own label
    const label = containerLabel({ spec: c.spec, ...(c.custom ? { custom: c.custom } : {}) });
    types.set(label, (types.get(label) ?? 0) + 1);
  }
  const roomsOn = (levelId: string) => d.rooms.filter((r) => r.levelId === levelId).length;
  const netMm2 = d.rooms.reduce((s, r) => s + r.areaMm2, 0);
  const t = d.takeoff.totals;
  return {
    levels: doc.levels.map((l, i) => {
      const tl = d.takeoff.levels.find((x) => x.levelId === l.id);
      return {
        name: l.name,
        elevation: formatLength(d.elevationsMm[i] ?? 0, doc.units),
        containers: tl?.containers ?? 0,
        footprint: tl && tl.footprintMm2 > 0 ? formatArea(tl.footprintMm2, doc.units) : '—',
        rooms: roomsOn(l.id),
      };
    }),
    containerTypes: [...types].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    totals: {
      containers: t.containers,
      doors: t.doors,
      windows: t.windows,
      rooms: d.rooms.length,
      footprint: formatArea(t.footprintMm2, doc.units),
      netInterior: d.rooms.length ? formatArea(netMm2, doc.units) : 'no rooms',
      interiorWall: formatLength(t.wallLengthMm, doc.units),
    },
    units: doc.units,
  };
}

export function projectChecks(doc: Design, d: Derived): ProjectCheck[] {
  const name = new Map(doc.levels.map((l) => [l.id, l.name]));
  return d.warnings.map((w) => ({
    severity: w.severity,
    level: name.get(w.levelId) ?? '',
    message: w.message,
    engineering: w.engineering,
  }));
}

export interface ProjectDrawings {
  figures: Figure[];
  pdf: Map<string, PdfFigure>;
  sheets: Sheet[];
  view3d: string | null;
}

const VIEW3D_W = 1600;
const VIEW3D_H = 1000;

/** The plan sheets (one per level, one scale) and the 3D view when WebGL is available. */
export async function projectDrawings(doc: Design, d: Derived, date: string, maker: string): Promise<ProjectDrawings> {
  const sheets = planSheets(doc, d.rooms, date, maker);
  const figures: Figure[] = [];
  const pdf = new Map<string, PdfFigure>();
  sheets.forEach((s, i) => {
    const ref = `plan-${i + 1}`;
    figures.push({ ref, caption: `${s.title || `Floor plan — ${doc.levels[i]!.name}`}, scale ${s.scale.label}` });
    pdf.set(ref, { kind: 'sheet', sheet: s });
  });
  const view3d = await render3DImage(doc, VIEW3D_W, VIEW3D_H);
  figures.push({ ref: 'view-3d', caption: '3D view (illustration, not to scale)' });
  if (view3d)
    pdf.set('view-3d', { kind: 'image', dataUrl: view3d, format: 'JPEG', widthPx: VIEW3D_W, heightPx: VIEW3D_H });
  return { figures, pdf, sheets, view3d };
}

const dataUrlBytes = (u: string): Uint8Array => {
  const b = atob(u.slice(u.indexOf(',') + 1));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
};

/** A vector sheet rasterised to PNG for Word (150 dpi). */
async function sheetPng(s: Sheet, dpi = 150): Promise<DocxImage> {
  const w = Math.round((s.widthMm / 25.4) * dpi);
  const h = Math.round((s.heightMm / 25.4) * dpi);
  const url = URL.createObjectURL(new Blob([sheetToSvg(s)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('the plan sheet could not be drawn'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('the plan sheet could not be drawn');
    return { data: new Uint8Array(await blob.arrayBuffer()), type: 'png', widthPx: w, heightPx: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Images for the Word version: each plan sheet as PNG, the 3D view as JPEG. */
export async function docxImages(dr: ProjectDrawings): Promise<Map<string, DocxImage>> {
  const out = new Map<string, DocxImage>();
  for (let i = 0; i < dr.sheets.length; i++) out.set(`plan-${i + 1}`, await sheetPng(dr.sheets[i]!));
  if (dr.view3d)
    out.set('view-3d', { data: dataUrlBytes(dr.view3d), type: 'jpeg', widthPx: VIEW3D_W, heightPx: VIEW3D_H });
  return out;
}

/**
 * Contractor lines for the project report (contractors.ts in the model). The approved products of
 * the last Products and prices check give the materials total and the overlap with prices that
 * include materials.
 */
export function projectContractors(
  doc: Design,
  derived: { takeoff2: { items: readonly { itemKey: string; trade: string }[] } },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  match: { results: Record<string, any>[]; summary: Record<string, any> } | null | undefined,
): ProjectContractors {
  const tradeOf = new Map(derived.takeoff2.items.map((i) => [i.itemKey, i.trade]));
  const approved = (match?.results ?? [])
    .filter((r) => r.status === 'approved' && r.approved)
    .map((r) => ({ itemKey: String(r.itemKey), trade: tradeOf.get(String(r.itemKey)) ?? '', extendedCents: (r.approved.extendedCents as number | null) ?? null }));
  const sum = contractorSummary(doc.contractors, new Date(), approved);
  const st = new Map(sum.lines.map((l) => [l.id, l]));
  return {
    rows: sum.lines.map((l) => {
      const p = doc.contractors![l.id]!;
      return {
        trade: CONTRACTOR_TRADES[p.trade].label,
        ...(p.contractor ? { contractor: p.contractor } : {}),
        ...(p.scope ? { scope: p.scope } : {}),
        basis: p.basis,
        amountCents: p.amountCents ?? null,
        ...(p.date ? { date: p.date } : {}),
        ...(p.expires ? { expires: p.expires } : {}),
        expired: st.get(l.id)!.expired,
        included: p.include,
        includesMaterials: p.includesMaterials,
        overlapCents: st.get(l.id)!.overlapCents,
      };
    }),
    includedCents: sum.includedCents,
    quotedCents: sum.quotedCents,
    estimatedCents: sum.estimatedCents,
    includedUnpriced: sum.includedUnpriced,
    materialsCents: (match?.summary?.approvedTotalCents as number | null | undefined) ?? null,
  };
}
