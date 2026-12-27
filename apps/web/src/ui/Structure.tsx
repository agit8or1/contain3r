/**
 * Structural reinforcement and welding (construction estimating directive §4, §5; milestone 6).
 * Members, connections, steel sections and engineering documents per element (a wall removal,
 * an opening in a container wall, or the project). Nothing is sized here: sections, weights,
 * bearing and stock lengths are entered from the engineer's design and the supplier; everything
 * stays preliminary engineering until an approved document covers the element, and any change
 * invalidates the approval. Every edit is one undo step.
 */
import { useMemo, useState } from 'react';
import {
  CONNECTION_CATEGORIES,
  CONNECTION_CATEGORY_LABELS,
  CONNECTION_METHODS,
  CONNECTION_METHOD_LABELS,
  DOCUMENT_KINDS,
  DOCUMENT_KIND_LABELS,
  LARGE_OPENING_FT,
  LENGTH_RULES,
  LENGTH_RULE_LABELS,
  MEMBER_ROLES,
  MEMBER_ROLE_LABELS,
  SAFETY_ITEMS,
  SAFETY_LABELS,
  SECTION_SHAPES,
  SECTION_SHAPE_LABELS,
  BOLTED_METHODS,
  documentStatus,
  type Connection,
  type ConnectionCategory,
  type ConnectionMethod,
  type Design,
  type EngineeringDocument,
  type MemberRole,
  type SectionShape,
  type SteelSection,
  type StructuralMember,
} from '@contain3r/model/v4';
import {
  addConnection,
  addEngineeringDocument,
  addMember,
  addSteelSection,
  approveDocument,
  removeConnection,
  removeEngineeringDocument,
  removeMember,
  removeSteelSection,
  revokeApproval,
  setConnection,
  setEngineeringDocument,
  setMember,
  setSafetyItem,
  setSteelSection,
  setStructureOptions,
} from '@contain3r/editor-core';
import { compareSchemes, structureReport, type StructuralElement } from '@contain3r/engine';
import { getLink, sha256Bytes, type ServerApi } from '../server';
import { useApi } from './api';
import { useEditor, useStore, useUi } from './hooks';

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
const f2 = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-US');
const ft = (mm: number) => mm / 304.8;
type Run = (m: Parameters<ReturnType<typeof useEditor>['run']>[0]) => void;

/** a number field saved on blur (empty = not entered) */
function NumIn({ label, value, onSave, step = 0.01, min = 0, id }: { label: string; value: number | undefined; onSave: (v: number | undefined) => void; step?: number; min?: number; id?: string }) {
  return (
    <label className="st-f">
      {label}{' '}
      <input type="number" min={min} step={step} id={id} defaultValue={value ?? ''} key={String(value)} style={{ width: 70 }} onBlur={(e) => onSave(num(e.target.value))} />
    </label>
  );
}
function TextIn({ label, value, onSave, width = 150, id }: { label: string; value: string | undefined; onSave: (v: string | undefined) => void; width?: number; id?: string }) {
  return (
    <label className="st-f">
      {label}{' '}
      <input type="text" id={id} defaultValue={value ?? ''} key={value ?? ''} style={{ width }} onBlur={(e) => onSave(e.target.value.trim() || undefined)} />
    </label>
  );
}
/** set or clear an optional field */
function put<T extends object, K extends keyof T>(o: T, k: K, v: T[K] | undefined): T {
  const n = { ...o };
  if (v === undefined) delete n[k];
  else n[k] = v;
  return n;
}

export function StructureSection() {
  const ed = useEditor();
  const s = useStore();
  const { derived } = useUi();
  const doc = s.doc;
  const st = doc.structure;
  const [err, setErr] = useState<string | null>(null);
  const run: Run = (m) => {
    const r = ed.run(m);
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const report = useMemo(() => structureReport(doc, derived.takeoff2), [doc, derived.takeoff2]);
  const sections = Object.values(st?.sections ?? {});
  const docs = Object.values(st?.documents ?? {});
  const cutting = report.elements.filter((e) => e.kind !== 'project');

  return (
    <div className="section" id="structure">
      <h2>Structure: reinforcement and welding</h2>
      <p className="fine">
        Enter the members and connections of the licensed engineer&apos;s design for each wall removal and each opening cut in a container
        wall. Contain3r never chooses a beam size, weld size, bearing length or capacity: lengths follow the opening, everything else is
        what you enter. It all stays <span className="tag eng">engineering</span> until an approved engineering document covers it; a later
        change to the element invalidates the approval. Budget allowances stay available meanwhile.
      </p>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {!cutting.length && <p className="fine">No steel is cut yet: add a wall removal or an opening in a container wall.</p>}

      <h3>Elements</h3>
      <div id="structure-elements">
        {report.elements.map((el) => (
          <ElementEditor key={el.id} el={el} doc={doc} sections={sections} run={run} flags={report.flags.filter((f) => f.elementId === el.id).map((f) => f.message)} />
        ))}
      </div>

      <h3>Steel sections</h3>
      <p className="fine">As the engineer&apos;s drawing names them; weight per foot from the steel manual or the supplier, with its source; the stock lengths the supplier sells.</p>
      <div id="structure-sections">
        {sections.map((x) => (
          <SectionEditor key={x.id} s={x} run={run} />
        ))}
        <button
          className="btn small"
          id="btn-structure-add-section"
          onClick={() => {
            const designation = prompt('Section designation, as on the engineer’s drawing (for example HSS 6x6x1/4):')?.trim();
            if (designation) run(addSteelSection({ shape: 'hss-rect', designation }).mutation);
          }}
        >
          Add section
        </button>
      </div>

      <h3>Engineering documents</h3>
      <div id="structure-documents">
        {docs.map((d) => (
          <DocumentEditor key={d.id} d={d} doc={doc} elements={report.elements} run={run} />
        ))}
        <button className="btn small" id="btn-structure-add-document" onClick={() => run(addEngineeringDocument({ title: 'Engineering document', kind: 'drawing', elements: [] }).mutation)}>
          Add document
        </button>
      </div>

      <h3>Steel schedule and cut list</h3>
      <div id="structure-schedule">
        {!report.schedule.sections.length && <p className="fine">No member with a section yet.</p>}
        {report.schedule.unspecified > 0 && <p className="fine warn">{report.schedule.unspecified} member(s) without a section are left out (missing specification).</p>}
        {report.schedule.sections.map((row) => {
          const plan = report.cutPlan.find((p) => p.sectionId === row.section.id);
          return (
            <div key={row.section.id} className="st-item" data-section={row.section.id}>
              <div className="st-head">
                <b>{row.section.designation}</b>
                <span className="n" data-role="lf">{f2(row.totalLf)} lf</span>
                <span className="n" data-role="weight">{row.weightLb === null ? 'weight ?' : `${f2(row.weightLb)} lb`}</span>
              </div>
              {row.pieces.length > 0 && <div className="fine">Pieces: {row.pieces.map((p) => `${f2(ft(p.lengthMm))} ft`).join(', ')}</div>}
              {row.plates.map((p, i) => (
                <div key={i} className="fine">
                  {p.count} × {p.wIn} × {p.lIn} in plate ({p.label})
                </div>
              ))}
              {plan?.noStock && <div className="fine warn">No stock lengths entered: no cut list.</div>}
              {plan?.results.map((r) => (
                <div key={r.stock.id} className="fine" data-stock={r.stock.id}>
                  {r.stock.label}: {r.tooLong.length ? <span className="warn">{r.tooLong.length} piece(s) longer than the stock (never spliced)</span> : `${r.sticks} bar(s), ${Math.round(r.waste * 100)} % offcut${r.proven ? ', fewest possible' : ''}`}
                  {plan.recommended === r.stock.id && <b> ← least steel bought</b>}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <h3>Welding</h3>
      <div id="structure-welds">
        {!report.welds.length && <p className="fine">No welded connection yet.</p>}
        {report.welds.map((w) => (
          <div key={w.itemKey} className="st-head" data-weld={w.itemKey}>
            <span>{w.label}</span>
            <span className="n">{w.gaps ? `${f2(w.lf)} lf + ${w.gaps} not specified` : `${f2(w.lf)} lf`}</span>
          </div>
        ))}
        <p className="fine">Weld length comes from each connection detail (joints × segments × segment length) or an allowance you enter, never from the cut length.</p>
      </div>

      <h3>Flags</h3>
      <ul className="fine" id="structure-flags">
        {report.flags.map((f, i) => (
          <li key={i} data-code={f.code} className="warn">
            {f.message}
          </li>
        ))}
      </ul>

      <h3>Hot-work safety</h3>
      <div id="structure-safety">
        {SAFETY_ITEMS.map((k) => (
          <label key={k} className="st-check">
            <input type="checkbox" data-item={k} checked={!!st?.safety?.[k]} onChange={(e) => run(setSafetyItem(k, e.target.checked))} /> {SAFETY_LABELS[k]}
          </label>
        ))}
      </div>
      <div className="row">
        <NumIn label="Flag openings from, ft" id="structure-large" value={st?.largeOpeningFt ?? LARGE_OPENING_FT} step={0.5} onSave={(v) => run(setStructureOptions({ largeOpeningFt: v ?? null }))} />
      </div>
    </div>
  );
}

function ElementEditor({ el, doc, sections, run, flags }: { el: StructuralElement; doc: Design; sections: SteelSection[]; run: Run; flags: string[] }) {
  const st = doc.structure;
  const key = el.kind === 'project' ? null : el.id;
  const members = Object.values(st?.members ?? {}).filter((m) => m.elementId === key);
  const conns = Object.values(st?.connections ?? {}).filter((c) => c.elementId === key);
  const [role, setRole] = useState<MemberRole>(el.kind === 'project' ? 'anchorage' : 'header');
  const [method, setMethod] = useState<ConnectionMethod>('gmaw');
  const [compare, setCompare] = useState(false);
  const docOf = Object.values(st?.documents ?? {}).find((d) => d.elements.includes(el.id));
  const status = docOf ? documentStatus(doc, docOf).state : null;
  const g = el.geometry;
  return (
    <div className="st-item" data-element={el.id}>
      <div className="st-head">
        <b>{el.label}</b>
        <span className="n">{g ? `${f2(ft(g.spanMm))} × ${f2(ft(g.heightMm))} ft${g.panels > 1 ? ', 2 walls' : ''}` : ''}</span>
        <span data-role="status" className={`tag ${status === 'approved' ? '' : 'eng'}`}>
          {status === 'approved' ? 'engineered' : status === 'invalidated' ? 'approval invalidated' : 'preliminary'}
        </span>
      </div>
      {flags.length > 0 && (
        <ul className="fine st-flags">
          {flags.map((f, i) => (
            <li key={i} className="warn">
              {f}
            </li>
          ))}
        </ul>
      )}
      {members.map((m) => (
        <MemberRow key={m.id} m={m} sections={sections} run={run} project={el.kind === 'project'} walls={g?.panels ?? 1} />
      ))}
      <div className="row">
        <select aria-label="Member role" data-role="add-role" value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
          {MEMBER_ROLES.map((r) => (
            <option key={r} value={r}>
              {MEMBER_ROLE_LABELS[r]}
            </option>
          ))}
        </select>{' '}
        <button className="btn small" data-action="add-member" onClick={() => run(addMember(key, role, el.kind === 'project' ? { length: 'fixed' } : {}).mutation)}>
          Add member
        </button>
      </div>
      {conns.map((c) => (
        <ConnectionRow key={c.id} c={c} run={run} />
      ))}
      <div className="row">
        <select aria-label="Connection method" data-role="add-method" value={method} onChange={(e) => setMethod(e.target.value as ConnectionMethod)}>
          {CONNECTION_METHODS.map((m) => (
            <option key={m} value={m}>
              {CONNECTION_METHOD_LABELS[m]}
            </option>
          ))}
        </select>{' '}
        <button className="btn small" data-action="add-connection" onClick={() => run(addConnection(key, method, el.kind === 'project' ? 'container-joining' : 'opening-reinforcement').mutation)}>
          Add connection
        </button>
        {el.kind === 'removal' && (
          <>
            {' '}
            <button className="btn small" data-action="compare" onClick={() => setCompare(!compare)} aria-expanded={compare}>
              Compare schemes
            </button>
          </>
        )}
      </div>
      {compare && el.kind === 'removal' && <SchemeTable doc={doc} el={el} />}
    </div>
  );
}

function MemberRow({ m, sections, run, project, walls }: { m: StructuralMember; sections: SteelSection[]; run: Run; project: boolean; walls: number }) {
  const save = (n: StructuralMember) => run(setMember(n));
  const sec = sections.find((x) => x.id === m.sectionId);
  const plate = sec?.shape === 'plate';
  return (
    <div className="st-sub" data-member={m.id}>
      <div className="st-head">
        <span>{MEMBER_ROLE_LABELS[m.role]}</span>
        <button className="btn small" aria-label="Remove member" onClick={() => run(removeMember(m.id))}>
          ×
        </button>
      </div>
      <select aria-label="Section" data-role="section" value={m.sectionId ?? ''} onChange={(e) => save({ ...m, sectionId: e.target.value || null })}>
        <option value="">Section not entered (missing specification)</option>
        {sections.map((x) => (
          <option key={x.id} value={x.id}>
            {x.designation}
          </option>
        ))}
      </select>
      <div className="row">
        {!plate && (
          <select aria-label="Length" data-role="length" value={m.length} onChange={(e) => save({ ...m, length: e.target.value as StructuralMember['length'] })}>
            {LENGTH_RULES.filter((r) => !project || r === 'fixed').map((r) => (
              <option key={r} value={r}>
                {LENGTH_RULE_LABELS[r]}
              </option>
            ))}
          </select>
        )}
        {!plate && m.length === 'span-plus-bearing' && <NumIn label="Bearing each end, in" value={m.bearingIn} onSave={(v) => save(put(m, 'bearingIn', v))} />}
        {!plate && m.length === 'fixed' && <NumIn label="Length, ft" value={m.lengthFt} onSave={(v) => save(put(m, 'lengthFt', v))} />}
        {plate && <NumIn label="Plate W, in" value={m.plateWIn} onSave={(v) => save(put(m, 'plateWIn', v))} />}
        {plate && <NumIn label="L, in" value={m.plateLIn} onSave={(v) => save(put(m, 'plateLIn', v))} />}
        <NumIn label="Count" step={1} min={1} value={m.count} onSave={(v) => save({ ...m, count: Math.max(1, Math.round(v ?? 1)) })} />
        {walls > 1 && (
          <label className="st-f">
            <input type="checkbox" checked={!!m.perWall} onChange={(e) => save(put(m, 'perWall', e.target.checked || undefined))} /> in each wall
          </label>
        )}
        <select aria-label="Fabrication" value={m.location} onChange={(e) => save({ ...m, location: e.target.value as StructuralMember['location'] })}>
          <option value="shop">Shop</option>
          <option value="site">On site</option>
        </select>
      </div>
    </div>
  );
}

function ConnectionRow({ c, run }: { c: Connection; run: Run }) {
  const save = (n: Connection) => run(setConnection(n));
  return (
    <div className="st-sub" data-connection={c.id}>
      <div className="st-head">
        <span>{CONNECTION_METHOD_LABELS[c.method]}</span>
        <button className="btn small" aria-label="Remove connection" onClick={() => run(removeConnection(c.id))}>
          ×
        </button>
      </div>
      <div className="row">
        <select aria-label="Method" value={c.method} onChange={(e) => save({ ...c, method: e.target.value as ConnectionMethod })}>
          {CONNECTION_METHODS.map((m) => (
            <option key={m} value={m}>
              {CONNECTION_METHOD_LABELS[m]}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={c.category} onChange={(e) => save({ ...c, category: e.target.value as ConnectionCategory })}>
          {CONNECTION_CATEGORIES.map((k) => (
            <option key={k} value={k}>
              {CONNECTION_CATEGORY_LABELS[k]}
            </option>
          ))}
        </select>
        <select aria-label="Where" value={c.location} onChange={(e) => save({ ...c, location: e.target.value as Connection['location'] })}>
          <option value="shop">Shop</option>
          <option value="site">On site</option>
        </select>
        <select aria-label="Weld length from" data-role="basis" value={c.basis} onChange={(e) => save({ ...c, basis: e.target.value as Connection['basis'] })}>
          <option value="detail">From the connection detail</option>
          <option value="allowance">Estimating allowance</option>
        </select>
      </div>
      <div className="row">
        <NumIn label="Joints" step={1} value={c.joints} onSave={(v) => save(put(c, 'joints', v === undefined ? undefined : Math.round(v)))} />
        {c.basis === 'detail' ? (
          <>
            <NumIn label="Segments/joint" step={1} min={1} value={c.segmentsPerJoint} onSave={(v) => save(put(c, 'segmentsPerJoint', v === undefined ? undefined : Math.max(1, Math.round(v))))} />
            <NumIn label="Segment, in" value={c.segmentLengthIn} onSave={(v) => save(put(c, 'segmentLengthIn', v))} />
          </>
        ) : (
          <NumIn label="Weld allowance, lf" value={c.allowanceLf} onSave={(v) => save(put(c, 'allowanceLf', v))} />
        )}
        {BOLTED_METHODS.has(c.method) && <NumIn label="Bolts/joint" step={1} value={c.boltsPerJoint} onSave={(v) => save(put(c, 'boltsPerJoint', v === undefined ? undefined : Math.round(v)))} />}
        <TextIn label="Weld size (as the detail states)" width={110} value={c.weldSize} onSave={(v) => save(put(c, 'weldSize', v))} />
      </div>
    </div>
  );
}

function SectionEditor({ s, run }: { s: SteelSection; run: Run }) {
  const save = (n: SteelSection) => run(setSteelSection(n));
  const plate = s.shape === 'plate';
  return (
    <div className="st-sub" data-section={s.id}>
      <div className="row">
        <TextIn label="Designation" value={s.designation} onSave={(v) => v && save({ ...s, designation: v })} />
        <select aria-label="Shape" value={s.shape} onChange={(e) => save({ ...s, shape: e.target.value as SectionShape })}>
          {SECTION_SHAPES.map((k) => (
            <option key={k} value={k}>
              {SECTION_SHAPE_LABELS[k]}
            </option>
          ))}
        </select>
        <button className="btn small" aria-label="Remove section" onClick={() => run(removeSteelSection(s.id))}>
          ×
        </button>
      </div>
      <div className="row">
        {plate ? <NumIn label="Weight, lb/sf" value={s.weightPsf} onSave={(v) => save(put(s, 'weightPsf', v))} /> : <NumIn label="Weight, lb/ft" value={s.weightPlf} onSave={(v) => save(put(s, 'weightPlf', v))} />}
        <TextIn label="Weight source" width={120} value={s.weightSource} onSave={(v) => save(put(s, 'weightSource', v))} />
        {!plate && (
          <TextIn
            label="Stock lengths, ft"
            width={90}
            value={s.stockFt?.join(', ')}
            onSave={(v) => {
              const list = (v ?? '')
                .split(/[,\s]+/)
                .map(Number)
                .filter((n) => n > 0);
              save(put(s, 'stockFt', list.length ? list : undefined));
            }}
          />
        )}
      </div>
    </div>
  );
}

function DocumentEditor({ d, doc, elements, run }: { d: EngineeringDocument; doc: Design; elements: StructuralElement[]; run: Run }) {
  const api = useApi();
  const ed = useEditor();
  const [busy, setBusy] = useState<string | null>(null);
  const status = documentStatus(doc, d);
  const save = (n: EngineeringDocument) => {
    const rest = { ...n };
    delete rest.approval;
    run(setEngineeringDocument(rest));
  };
  const attach = async (file: File) => {
    setBusy('Reading the file…');
    const buf = new Uint8Array(await file.arrayBuffer());
    const meta = { name: file.name.slice(0, 200) || 'document', mediaType: file.type || 'application/octet-stream', bytes: buf.length, sha256: await sha256Bytes(buf) };
    let storedId: string | undefined;
    let note: string | null = 'Recorded by name, size and fingerprint; the file itself stays where you keep it (save the project to the server to store files with it).';
    const link = await getLink(ed.repo, doc.id);
    if (api && link) {
      setBusy('Storing the file with the project…');
      const r = await storeFile(api, link.projectId, meta.name, meta.mediaType, buf);
      if (r.ok) {
        storedId = r.id;
        note = null;
      } else note = `Not stored on the server (${r.error}); recorded by name, size and fingerprint.`;
    }
    save({ ...d, file: { ...meta, ...(storedId ? { storedId } : {}) } });
    setBusy(note);
  };
  return (
    <div className="st-item" data-document={d.id}>
      <div className="st-head">
        <TextIn label="Title" value={d.title} width={170} onSave={(v) => v && save({ ...d, title: v })} />
        <span data-role="status" className={`tag ${status.state === 'approved' ? '' : 'eng'}`}>
          {status.state === 'approved' ? 'approved' : status.state === 'invalidated' ? 'invalidated by a change' : 'not approved'}
        </span>
      </div>
      <div className="row">
        <select aria-label="Kind" value={d.kind} onChange={(e) => save({ ...d, kind: e.target.value as EngineeringDocument['kind'] })}>
          {DOCUMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {DOCUMENT_KIND_LABELS[k]}
            </option>
          ))}
        </select>
        <TextIn label="Engineer" value={d.engineer} width={130} onSave={(v) => save(put(d, 'engineer', v))} />
        <TextIn label="Licence" value={d.license} width={80} onSave={(v) => save(put(d, 'license', v))} />
        <TextIn label="Date" value={d.date} width={90} onSave={(v) => save(put(d, 'date', v))} />
        <TextIn label="Drawing / reference" value={d.reference} width={130} onSave={(v) => save(put(d, 'reference', v))} />
      </div>
      <div className="row">
        <label className="st-f">
          File <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx" onChange={(e) => e.target.files?.[0] && void attach(e.target.files[0])} />
        </label>
        {d.file && (
          <span className="fine" data-role="file">
            {d.file.name} ({Math.round(d.file.bytes / 1024)} KB{d.file.storedId ? ', stored with the project' : ''})
          </span>
        )}
      </div>
      {busy && <div className="fine">{busy}</div>}
      <div className="fine">Covers:</div>
      {elements.map((el) => (
        <label key={el.id} className="st-check">
          <input
            type="checkbox"
            data-covers={el.id}
            checked={d.elements.includes(el.id)}
            onChange={(e) => save({ ...d, elements: e.target.checked ? [...d.elements, el.id] : d.elements.filter((x) => x !== el.id) })}
          />{' '}
          {el.label}
        </label>
      ))}
      {status.state === 'invalidated' && <div className="note bad">Changed since approval: {status.changed.map((id) => elements.find((e) => e.id === id)?.label ?? id).join(', ')}. Have the engineer review the change, then approve again.</div>}
      <div className="row">
        <button className="btn small" data-action="approve" onClick={() => run(approveDocument(d.id))} title="Record that the licensed engineer’s design applies to the covered elements as they are now">
          {status.state === 'not-approved' ? 'Approve: the engineer’s design applies' : 'Approve again'}
        </button>{' '}
        {d.approval && (
          <button className="btn small" data-action="revoke" onClick={() => run(revokeApproval(d.id))}>
            Withdraw approval
          </button>
        )}{' '}
        <button className="btn small" aria-label="Remove document" onClick={() => run(removeEngineeringDocument(d.id))}>
          Remove
        </button>
      </div>
    </div>
  );
}

async function storeFile(api: ServerApi, projectId: string, name: string, mediaType: string, buf: Uint8Array): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const r = await api.req<{ id: string }>('POST', `projects/${encodeURIComponent(projectId)}/files`, { name, mediaType, dataBase64: btoa(bin) });
  return r.ok ? { ok: true, id: r.data.id } : { ok: false, error: r.error ?? 'refused' };
}

function SchemeTable({ doc, el }: { doc: Design; el: StructuralElement }) {
  const j = doc.entities[el.id];
  if (j?.kind !== 'join' || !el.geometry) return null;
  const a = doc.entities[j.a];
  const b = doc.entities[j.b];
  if (a?.kind !== 'container' || b?.kind !== 'container') return null;
  // the whole shared wall: the removal as a full join (no extents) through the same geometry
  const full = structureReport({ ...doc, entities: { ...doc.entities, [j.id]: { ...j, removal: undefined } } }, { records: [] }).elements.find((e) => e.id === j.id)?.geometry;
  const rows = compareSchemes(doc, j.id, { fullLenMm: full?.spanMm ?? el.geometry.spanMm, partialLenMm: el.geometry.spanMm, heightMm: el.geometry.heightMm, fullHeightMm: full?.heightMm ?? el.geometry.heightMm });
  return (
    <div className="st-compare" data-role="schemes">
      {rows.map((r) => (
        <div key={r.scheme} className="st-sub" data-scheme={r.scheme}>
          <div className="st-head">
            <b>{r.label}</b>
            <span className="n">{f2(r.clearFt)} ft clear</span>
          </div>
          <div className="fine">
            Steel removed {f2(r.removedSf)} sf, cut {f2(r.cutLf)} lf. Members: {r.members.map((m) => `${m.count} × ${m.role}${m.eachFt ? ` (${f2(m.eachFt)} ft)` : ''}`).join('; ')}.
          </div>
          <div className="fine">{r.notes.join(' ')}</div>
        </div>
      ))}
      <p className="fine">Geometry only: member sizes, weights and costs come from the engineer&apos;s design and your rates.</p>
    </div>
  );
}
