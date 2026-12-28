/**
 * Pictures of the design wizard: a small diagram of each layout and a floor sketch of the home that
 * would be built, drawn from the design itself.
 */
import { CONTAINER_SPECS, FURNITURE_DEFS, type Design, type FurnitureEntity, type SpecId, type WizardLayout } from '@contain3r/model/v4';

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

function Item({ e }: { e: FurnitureEntity }) {
  const f = FURNITURE_DEFS[e.type];
  const [w, h] = e.rot === 90 || e.rot === 270 ? [f.depthMm, f.widthMm] : [f.widthMm, f.depthMm];
  return (
    <rect x={e.cx - w / 2} y={e.cy - h / 2} width={w} height={h} className="item">
      <title>{f.label}</title>
    </rect>
  );
}

/** Each floor of the design: containers, inner walls and doors. */
export function FloorSketch({ design, furnished = false, id = 'wizard-sketch' }: { design: Design; furnished?: boolean; id?: string }) {
  const es = Object.values(design.entities);
  const boxes = es.flatMap((e) => {
    if (e.kind !== 'container') return [];
    const s = CONTAINER_SPECS[e.spec as SpecId].external;
    const [w, h] = e.rot === 90 || e.rot === 270 ? [s.widthMm, s.lengthMm] : [s.lengthMm, s.widthMm];
    return [{ id: e.id, level: e.levelId, label: e.label ?? '', x: e.cx - w / 2, y: e.cy - h / 2, w, h }];
  });
  const minX = Math.min(...boxes.map((b) => b.x)) - 300;
  const minY = Math.min(...boxes.map((b) => b.y)) - 300;
  const w = Math.max(...boxes.map((b) => b.x + b.w)) + 300 - minX;
  const h = Math.max(...boxes.map((b) => b.y + b.h)) + 300 - minY;
  return (
    <div className="wizard-sketch" id={id}>
      {design.levels.map((l) => (
        <figure key={l.id}>
          <svg viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label={`${l.name} floor: ${boxes.filter((b) => b.level === l.id).length} containers`}>
            {boxes
              .filter((b) => b.level === l.id)
              .map((b) => (
                <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} className="box">
                  <title>{b.label}</title>
                </rect>
              ))}
            {es.map((e) =>
              e.levelId !== l.id ? null : e.kind === 'furniture' ? (
                furnished && <Item key={e.id} e={e} />
              ) : e.kind === 'wall' ? (
                <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} className="wall" />
              ) : e.kind === 'outdoor' && e.type === 'stairsInterior' ? (
                <rect key={e.id} x={e.cx - (e.rot % 180 ? e.depthMm : e.widthMm) / 2} y={e.cy - (e.rot % 180 ? e.widthMm : e.depthMm) / 2} width={e.rot % 180 ? e.depthMm : e.widthMm} height={e.rot % 180 ? e.widthMm : e.depthMm} className="stair" />
              ) : null,
            )}
          </svg>
          <figcaption className="fine">{design.levels.length === 1 ? 'Floor sketch, street side at the top' : l.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
