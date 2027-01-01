/** Prices the owner collected: read from a file, looked over first, kept in the design, and given out as a list to fill in. Nothing leaves this computer. */
import { useMemo, useState } from 'react';
import { FRESH_DAYS, PRICE_NOTE_LIMIT, PRICE_REACH, priceAge, priceConflicts, reachOf, type PriceNote } from '@contain3r/model/v4';
import { PRICE_LINES, planCost, priceTemplate, readPriceJson, readPriceRows, readXlsxRows, toCsv, type PriceList } from '@contain3r/reports';
import { parseCsv } from '@contain3r/catalog';
import { setCosting } from '@contain3r/editor-core';
import { download, safeFileName } from '../export';
import { useEditor, useStore } from './hooks';

const LABEL = new Map(PRICE_LINES.map((x) => [x.key, x.label]));
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const MAX_FILE = 10_000_000;

async function read(file: File): Promise<PriceList> {
  const fail = (message: string): PriceList => ({ notes: [], errors: [{ row: 1, message }] });
  if (file.size > MAX_FILE) return fail('this file is larger than 10 MB');
  try {
    if (/\.xlsx$/i.test(file.name)) return readPriceRows(readXlsxRows(new Uint8Array(await file.arrayBuffer())));
    const text = await file.text();
    return /\.json$/i.test(file.name) ? readPriceJson(text) : readPriceRows(parseCsv(text));
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'this file cannot be read');
  }
}

export function PriceNotes() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [found, setFound] = useState<(PriceList & { name: string }) | null>(null);
  const c = useMemo(() => planCost(doc), [doc]);
  const notes = doc.costing?.prices ?? [];
  const home = typeof doc.conditions?.location?.value === 'string' ? doc.conditions.location.value : undefined;
  const today = new Date().toISOString().slice(0, 10);
  const fresh = doc.costing?.freshDays ?? FRESH_DAYS;
  const clashes = priceConflicts(notes, home);
  const save = (prices: PriceNote[], label: string) => ed.run(setCosting({ prices }, label));
  const same = (a: PriceNote, b: PriceNote) => JSON.stringify(a) === JSON.stringify(b);
  const fresher = found?.notes.filter((n) => !notes.some((x) => same(x, n))) ?? [];
  return (
    <section id="price-notes">
      <h3>Prices you collected</h3>
      <p className="fine">
        A price here takes the place of the published one: a quote for this home first, then a price for the place, its state, the country, and the newest of them. {home ? `This home stands in ${home}.` : 'Enter the location under Site conditions: without it, only prices for the whole country are used.'} They stay in your design file.
      </p>
      <p>
        <button className="btn" id="price-template" onClick={() => download(`${safeFileName(doc.name)}-prices.csv`, new Blob([toCsv(priceTemplate(c.rows))], { type: 'text/csv' }))}>List to fill in (CSV)</button>{' '}
        <label className="btn">
          Read a price list
          <input
            id="price-notes-file" type="file" accept=".csv,.xlsx,.json" style={{ display: 'block' }}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f).then((r) => setFound({ ...r, name: f.name })); }}
          />
        </label>
      </p>
      {found && (
        <div id="price-found" role="status">
          <p><b>{found.name}</b>: {found.notes.length} {found.notes.length === 1 ? 'price' : 'prices'} can be read{fresher.length !== found.notes.length ? `, ${found.notes.length - fresher.length} of them already here` : ''}{found.errors.length ? `, ${found.errors.length} ${found.errors.length === 1 ? 'row' : 'rows'} cannot` : ''}.</p>
          {found.errors.length > 0 && <ul>{found.errors.slice(0, 30).map((x) => <li key={`${x.row}${x.message}`}>Row {x.row}: {x.message}</li>)}</ul>}
          <button className="btn" disabled={!fresher.length || notes.length + fresher.length > PRICE_NOTE_LIMIT} onClick={() => { if (save([...notes, ...fresher], `Add ${fresher.length} prices`).ok) setFound(null); }}>Add {fresher.length}</button>{' '}
          <button className="btn" onClick={() => setFound(null)}>Cancel</button>
        </div>
      )}
      {clashes.length > 0 && <ul id="price-clashes">{clashes.map((x) => <li key={x.key + x.low.supplier + x.high.supplier}>{LABEL.get(x.key) ?? x.key}: {x.low.supplier} says {usd(x.low.cents)}, {x.high.supplier} {usd(x.high.cents)}. One of them may be for other work.</li>)}</ul>}
      {notes.length > 0 && (
        <>
          <label>Call a price old after <input className="input" type="number" min={1} max={3650} style={{ width: 70 }} key={fresh} defaultValue={fresh} aria-label="Days after which a price is old" onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > 0 && n !== fresh) ed.run(setCosting({ freshDays: n }, 'Change when a price is old')); }} /> days</label>
          <table className="qty" id="price-notes-table">
            <thead><tr><th>For</th><th>Price</th><th>From</th><th /></tr></thead>
            <tbody>
              {notes.map((n, i) => {
                const age = priceAge(n, today, fresh);
                return (
                  <tr key={`${i}${n.key}`}>
                    <th scope="row">{LABEL.get(n.key) ?? n.key}</th>
                    <td className="n">{usd(n.cents)}/{n.unit}<div className="fine">{n.includes === 'installed' ? 'with the work' : 'material only'}{n.from ? `, from ${n.from}` : ''}</div></td>
                    <td>{n.quote ? 'Quote: ' : ''}{n.supplier}, {n.date}{age.expired ? <b>, no longer valid</b> : age.old ? <b>, old: ask again</b> : ''}<div className="fine">{n.place ? `${n.place}: ` : ''}{PRICE_REACH[reachOf(n.place, home)]}</div></td>
                    <td><button className="btn small" aria-label={`Remove the price of ${n.supplier} for ${LABEL.get(n.key) ?? n.key}`} onClick={() => save(notes.filter((_, j) => j !== i), 'Remove a price')}>Remove</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
