/**
 * Pictures of the design wizard: a small diagram of each layout and a floor sketch of the home that
 * would be built, drawn from the design itself.
 */
import { openingHost, openingPlacement } from '@contain3r/geometry';
import { CONTAINER_SPECS, FURNITURE_DEFS, OPENING_DEFS, type Design, type FurnitureEntity, type OpeningEntity, type SpecId, type WizardLayout } from '@contain3r/model/v4';

/** container rectangles (x, y, width, height) of each layout's diagram, in a 32 × 24 box */
const DIAGRAMS: Readonly<Record<WizardLayout, readonly (readonly [number, number, number, number])[]>> = {
  side: [[6, 3, 20, 4.5], [6, 7.5, 20, 4.5], [6, 12, 20, 4.5], [6, 16.5, 20, 4.5]],
  line: [[1, 9, 15, 4], [16, 9, 15, 4], [1, 13, 15, 4], [16, 13, 15, 4]],
  l: [[7, 4, 18, 4.5], [20.5, 8.5, 4.5, 13]],
  t: [[7, 4, 18, 4.5], [13, 8.5, 4.5, 13]],
  z: [[1, 3, 15, 4.5], [11.5, 7.5, 4.5, 9], [11.5, 16.5, 15, 4.5]],
  h: [[7, 2, 18, 4.5], [13.7, 6.5, 4.5, 11], [7, 17.5, 18, 4.5]],
  e: [[7, 4, 18, 4.5], [20.5, 8.5, 4.5, 13], [13.7, 8.5, 4.5, 13], [7, 8.5, 4.5, 13]],
  u: [[7, 4, 18, 4.5], [20.5, 8.5, 4.5, 13], [7, 8.5, 4.5, 13]],
  square: [[7, 2, 18, 4.5], [20.5, 6.5, 4.5, 11], [7, 17.5, 18, 4.5], [7, 6.5, 4.5, 11]],
  pinwheel: [[6, 2, 15.5, 4.5], [21.5, 2, 4.5, 15.5], [10.5, 17.5, 15.5, 4.5], [6, 6.5, 4.5, 15.5]],
};

export function LayoutDiagram({ layout }: { layout: WizardLayout }) {
  return (
    <svg viewBox="0 0 32 24" className="wizard-diagram" aria-hidden="true">
      {DIAGRAMS[layout].map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} />
      ))}
    </svg>
  );
}

function Item({ e, mark }: { e: FurnitureEntity; mark: boolean }) {
  const f = FURNITURE_DEFS[e.type];
  const [w, h] = e.rot === 90 || e.rot === 270 ? [f.depthMm, f.widthMm] : [f.widthMm, f.depthMm];
  return (
    <rect x={e.cx - w / 2} y={e.cy - h / 2} width={w} height={h} className={mark ? 'item mark' : 'item'}>
      <title>{f.label}</title>
    </rect>
  );
}

/** a door, window or opening, as a light line in its wall */
function Gap({ design, e, mark }: { design: Design; e: OpeningEntity; mark: boolean }) {
  const p = openingPlacement(e, openingHost(design, e));
  if (!p) return null;
  const [x, y] = [(-p.normal.y * e.widthMm) / 2, (p.normal.x * e.widthMm) / 2];
  return (
    <line x1={p.center.x - x} y1={p.center.y - y} x2={p.center.x + x} y2={p.center.y + y} className={mark ? 'gap mark' : 'gap'}>
      <title>{OPENING_DEFS[e.type].label}</title>
    </line>
  );
}

/** what another version has here and this one has not, or has elsewhere; floors go by their number */
function Was({ design, floor, boxes, marks }: { design: Design; floor: number; boxes: readonly { id: string; level: string; label: string; x: number; y: number; w: number; h: number }[]; marks?: ReadonlySet<string> }) {
  const on = design.levels[floor]?.id;
  return (
    <g className="was">
      {boxes.map((b) => b.level === on && marks?.has(b.id) && <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} className="box" />)}
      {Object.values(design.entities).map((e) =>
        e.levelId !== on || !marks?.has(e.id) ? null : e.kind === 'furniture' ? (
          <Item key={e.id} e={e} mark={false} />
        ) : e.kind === 'wall' ? (
          <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} className="wall" />
        ) : e.kind === 'opening' ? (
          <Gap key={e.id} design={design} e={e} mark={false} />
        ) : null,
      )}
    </g>
  );
}

/** Each floor of the design: containers, inner walls and doors. */
export function FloorSketch({ design, furnished = false, id = 'wizard-sketch', marks, under }: { design: Design; furnished?: boolean; id?: string; marks?: ReadonlySet<string>; under?: Design }) {
  const es = Object.values(design.entities);
  const boxesOf = (d: Design) => Object.values(d.entities).flatMap((e) => {
    if (e.kind !== 'container') return [];
    const s = CONTAINER_SPECS[e.spec as SpecId].external;
    const [w, h] = e.rot === 90 || e.rot === 270 ? [s.widthMm, s.lengthMm] : [s.lengthMm, s.widthMm];
    return [{ id: e.id, level: e.levelId, label: e.label ?? '', x: e.cx - w / 2, y: e.cy - h / 2, w, h }];
  });
  const boxes = boxesOf(design);
  const old = under ? boxesOf(under) : [];
  const all = [...boxes, ...old];
  const minX = Math.min(...all.map((b) => b.x)) - 300;
  const minY = Math.min(...all.map((b) => b.y)) - 300;
  const w = Math.max(...all.map((b) => b.x + b.w)) + 300 - minX;
  const h = Math.max(...all.map((b) => b.y + b.h)) + 300 - minY;
  return (
    <div className="wizard-sketch" id={id}>
      {design.levels.map((l) => (
        <figure key={l.id}>
          <svg viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label={`${l.name} floor: ${boxes.filter((b) => b.level === l.id).length} containers`}>
            {boxes
              .filter((b) => b.level === l.id)
              .map((b) => (
                <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} className={under && marks?.has(b.id) ? 'box mark' : 'box'}>
                  <title>{b.label}</title>
                </rect>
              ))}
            {es.map((e) =>
              e.levelId !== l.id ? null : e.kind === 'furniture' ? (
                furnished && <Item key={e.id} e={e} mark={!!marks?.has(e.id)} />
              ) : e.kind === 'wall' ? (
                <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} className={marks?.has(e.id) ? 'wall mark' : 'wall'} />
              ) : e.kind === 'opening' ? (
                furnished && <Gap key={e.id} design={design} e={e} mark={!!marks?.has(e.id)} />
              ) : e.kind === 'outdoor' && e.type === 'stairsInterior' ? (
                <rect key={e.id} x={e.cx - (e.rot % 180 ? e.depthMm : e.widthMm) / 2} y={e.cy - (e.rot % 180 ? e.widthMm : e.depthMm) / 2} width={e.rot % 180 ? e.depthMm : e.widthMm} height={e.rot % 180 ? e.widthMm : e.depthMm} className="stair" />
              ) : null,
            )}
            {under && <Was design={under} floor={design.levels.indexOf(l)} boxes={old} marks={marks} />}
          </svg>
          <figcaption className="fine">{design.levels.length === 1 ? 'Floor sketch, street side at the top' : l.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
