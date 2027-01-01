/** What the trades worked out for this design: the owner records it, and a later change makes it out of date. */
import { useState } from 'react';
import { TRADE_RECORDS, TRADE_RECORD_IDS, TRADE_REFERENCE_LENGTH, tradeRecordNote } from '@contain3r/model/v4';
import { setTradeRecord } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

export function TradeRecordsSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [err, setErr] = useState<string | null>(null);
  const save = (...a: Parameters<typeof setTradeRecord>) => {
    const r = ed.run(setTradeRecord(...a));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  return (
    <div className="section" id="trade-records">
      <h2>Calculations of the trades</h2>
      <p className="fine">Tick what you have on paper for this design. The program does not read or check it. When something it was made for changes, the tick stops counting until you confirm it.</p>
      {TRADE_RECORD_IDS.map((id) => {
        const r = doc.tradeRecords?.[id];
        const note = tradeRecordNote(doc, id);
        return (
          <div key={id} data-record={id}>
            <label className="line">
              <input type="checkbox" checked={!!r?.documented} onChange={(e) => save(id, { documented: e.target.checked, ...(r?.reference ? { reference: r.reference } : {}) })} /> {TRADE_RECORDS[id].label}
            </label>
            <label>
              Reference{' '}
              <input aria-label={`${TRADE_RECORDS[id].label}: reference`} maxLength={TRADE_REFERENCE_LENGTH} defaultValue={r?.reference ?? ''} key={r?.reference ?? ''} placeholder="Who made it, number and date" onBlur={(e) => e.target.value.trim() !== (r?.reference ?? '') && save(id, { documented: !!r?.documented, reference: e.target.value })} />
            </label>
            {note && (
              <p className="note warn" data-role="record-note">
                {note}{' '}
                <button className="btn small" onClick={() => save(id, { documented: true, ...(r?.reference ? { reference: r.reference } : {}) })}>
                  It applies to the design as it is now
                </button>
              </p>
            )}
          </div>
        );
      })}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
