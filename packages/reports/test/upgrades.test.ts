/** Optional upgrades stand apart from the home (cost directive, sections 41 to 43 and 52). */
import { describe, expect, it } from 'vitest';
import { UPGRADE_IDS, costingSchema, sampleDesign, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { UPGRADE_PRICES, buildPlans, planCost, upgradePlan } from '../src/index.js';

const home = () => structuredClone(sampleDesign('two-bedroom', new Date(0))!);
const put = (d: Design, type: DeviceEntity['type'], n: number) => { for (let i = 0; i < n; i++) d.entities[`${type}-x${i}`] = { id: `${type}-x${i}`, kind: 'device', type, levelId: d.levels[0]!.id, cx: 1000 + i * 500, cy: 1000, rot: 0, heightMm: 1200 } as DeviceEntity; };
const line = (d: Design, id: string, pct?: number) => upgradePlan(d, pct).lines.find((l) => l.id === id)!;

describe('optional upgrades', () => {
  it('nothing is wanted until it is drawn or chosen', () => {
    const u = upgradePlan(home());
    expect(u).toMatchObject({ cents: 0, open: [] });
    expect(u.lines).toHaveLength(UPGRADE_IDS.length);
  });
  it('what is drawn is counted; a camera has its cable in its price, so it is no network cable besides', () => {
    const d = home();
    put(d, 'camera', 4); put(d, 'evCharger', 1); put(d, 'networkRack', 1); put(d, 'accessPoint', 2);
    const before = upgradePlan(d);
    expect(line(d, 'camera')).toMatchObject({ quantity: 4, cents: 130_000 });
    expect(line(d, 'carCharger').cents).toBe(170_000);
    const cables = line(d, 'dataOutlet').quantity;
    expect(cables).toBeGreaterThanOrEqual(2);
    put(d, 'camera', 8);
    expect(line(d, 'dataOutlet').quantity).toBe(cables);
    expect(before.open).toEqual(['Network cabinet', 'Wi-Fi access point']);
  });
  it('panels by their watts, the battery by its kWh', () => {
    const d = home();
    d.power = { panels: 20, panelWatts: 400, batteryWh: 13_500 };
    expect(line(d, 'solar')).toMatchObject({ quantity: 8000, cents: 2_240_000 });
    expect(line(d, 'battery').cents).toBe(1_795_500);
  });
  it('the number and price of the owner win, and the local index leaves that price alone', () => {
    const d = home();
    put(d, 'evCharger', 1);
    d.costing = { upgrades: { carCharger: { count: 0 }, hoseBib: { count: 2 }, recirculation: { count: 1, cents: 90_000 } } };
    expect(line(d, 'carCharger').quantity).toBe(0);
    expect(line(d, 'hoseBib', 110).cents).toBe(61_600);
    expect(line(d, 'recirculation', 110)).toMatchObject({ cents: 90_000, lowCents: 90_000, own: true });
    expect(costingSchema.safeParse(d.costing).success).toBe(true);
    expect(costingSchema.safeParse({ upgrades: { hoseBib: { count: -1 } } }).success).toBe(false);
  });
  it('the total of the home stays as it is', () => {
    const d = home();
    const was = planCost(d).totalCents;
    d.costing = { upgrades: { solar: { count: 8000 } } };
    expect(planCost(d).totalCents).toBe(was);
  });
  it('every price has a source with a date, and its middle lies in its range', () => {
    for (const [id, p] of Object.entries(UPGRADE_PRICES)) {
      expect(p!.low, id).toBeLessThan(p!.mid);
      expect(p!.mid, id).toBeLessThan(p!.high);
      for (const s of p!.sources) expect(s.url).toMatch(/^https:\/\//);
      if (p!.sources.length === 1) expect(p!.weak, id).toBeTruthy();
    }
  });
  it('the plans list them apart, those without a price by name', () => {
    const d = home();
    const say = (x: Design) => buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: x, takeoff: computeTakeoffV2(x), rooms: [], parts: ['costs'] }).doc.sections.find((s) => s.heading === 'Optional upgrades');
    expect(say(d)).toBeUndefined();
    d.costing = { upgrades: { hoseBib: { count: 2 }, leakStop: { count: 1 } } };
    const s = say(d)!;
    expect(s.paragraphs!.join(' ')).toContain('not in the total of the home');
    expect(s.table!.rows.map((r) => r[0])).toEqual(['Outdoor faucet', 'Automatic shut-off on a leak']);
    expect(JSON.stringify(s)).toContain('no price');
  });
});
