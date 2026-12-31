/** The owner's own limits for cutting boards (brief of 2026-12-31, section 20). */
import { setBoardCutting } from '@contain3r/editor-core';
import { BOARD_CUTS, formatLength, type BoardCut, type BoardCutting } from '@contain3r/model/v4';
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
      <p className="fine">Tick one to enter your own. The cutting diagrams, the number of sheets and the build plans go by it. A wall narrower than the narrowest piece is still covered. The maker’s instructions for the board come first.</p>
    </details>
  );
}
