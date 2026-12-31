/** The owner's own limits for cutting boards (brief of 2026-12-31, section 20). */
import { setBoardCutting } from '@contain3r/editor-core';
import { SHEET_SIZES } from '@contain3r/engine';
import { BOARD_CUTS, MOST_AT_HAND, formatLength, type BoardCut, type BoardCutting, type StockSize } from '@contain3r/model/v4';
import { LengthInput } from './Inspector';
import { useEditor, useStore } from './hooks';

const KEYS = Object.keys(BOARD_CUTS) as BoardCut[];

export function BoardCuttingSection() {
  const ed = useEditor();
  const { boardCutting: own, units } = useStore().doc;
  const n = own ? Object.keys(own).length : 0;
  const put = (k: BoardCut, v: number | undefined): BoardCutting | null => {
    const next = { ...own };
    if (v === undefined) delete next[k];
    else next[k] = v;
    return Object.keys(next).length ? next : null;
  };
  const rest = (change: Partial<BoardCutting>, drop: 'share' | 'have' | null = null): BoardCutting | null => {
    const next: BoardCutting = { ...own, ...change };
    if (drop) delete next[drop];
    return Object.keys(next).length ? next : null;
  };
  const stock = (size: StockSize, count: number) => {
    const have = { ...own?.have };
    if (count > 0) have[size] = count;
    else delete have[size];
    return ed.run(setBoardCutting(Object.keys(have).length ? rest({ have }) : rest({}, 'have'))).ok;
  };
  return (
    <details id="board-cutting">
      <summary>
        How boards are cut <span className="fine">{n ? `${n} of your own` : 'values of the program'}</span>
      </summary>
      {KEYS.map((k) => {
        const { usual, label, limits } = BOARD_CUTS[k];
        return (
          <div key={k} data-cut={k}>
            <label className="line">
              <input id={`cut-${k}-on`} type="checkbox" checked={own?.[k] !== undefined} onChange={(e) => ed.run(setBoardCutting(put(k, e.target.checked ? usual : undefined)))} /> {label} <span className="fine">{formatLength(usual, units)}</span>
            </label>
            {own?.[k] !== undefined && <LengthInput id={`cut-${k}`} label="Your own" mm={own[k]!} units={units} min={limits[0]} max={limits[1]} onCommit={(v) => ed.run(setBoardCutting(put(k, v))).ok} />}
          </div>
        );
      })}
      <label className="line">
        <input id="cut-share" type="checkbox" checked={!!own?.share} onChange={(e) => ed.run(setBoardCutting(e.target.checked ? rest({ share: true }) : rest({}, 'share')))} /> Use offcuts on other walls and ceilings too <span className="fine">fewer sheets, more to keep track of</span>
      </label>
      <fieldset id="cut-have">
        <legend>Whole sheets of gypsum board at hand</legend>
        {SHEET_SIZES.filter((z) => z.system === (units === 'metric' ? 'metric' : 'imperial') || own?.have?.[z.id as StockSize]).map((z) => (
          <label className="line" key={z.id}>
            {z.label}{' '}
            <input id={`cut-have-${z.id}`} type="number" min={0} max={MOST_AT_HAND} step={1} key={own?.have?.[z.id as StockSize] ?? 0} defaultValue={own?.have?.[z.id as StockSize] ?? 0} onBlur={(e) => { const v = Number(e.target.value); if (v !== (own?.have?.[z.id as StockSize] ?? 0) && !stock(z.id as StockSize, v)) e.target.value = String(own?.have?.[z.id as StockSize] ?? 0); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
        ))}
      </fieldset>
      <p className="fine">Tick one to enter your own. The cutting diagrams, the number of sheets and the build plans go by it. A wall narrower than the narrowest piece is still covered. The maker’s instructions for the board come first.</p>
    </details>
  );
}
