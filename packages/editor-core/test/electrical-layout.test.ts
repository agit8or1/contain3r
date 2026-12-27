/** The automatic electrical layout replaces its own devices only, as one step to undo. */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type DeviceEntity } from '@contain3r/model/v4';
import { withElectrical } from '@contain3r/engine';
import { EditorStore, setAutoDevices } from '../src/index.js';

const devices = (s: EditorStore) => Object.values(s.doc.entities).filter((e): e is DeviceEntity => e.kind === 'device');

describe('setAutoDevices', () => {
  it('replaces automatic devices, keeps those placed by hand, and undoes in one step', () => {
    const s = new EditorStore(wizardDesign({}));
    const all = Object.values(withElectrical(s.doc).entities).filter((e): e is DeviceEntity => e.kind === 'device');
    expect(all.length).toBeGreaterThan(20);
    const mine: DeviceEntity = { ...all[0]!, id: 'mine' };
    delete mine.auto;
    s.doc.entities.mine = mine;
    expect(s.execute(setAutoDevices(all)).ok).toBe(true);
    expect(devices(s)).toHaveLength(all.length + 1);
    expect(s.execute(setAutoDevices(all.slice(0, 5))).ok).toBe(true);
    expect(devices(s)).toHaveLength(6);
    expect(s.doc.entities.mine).toEqual(mine);
    s.undo();
    expect(devices(s)).toHaveLength(all.length + 1);
  });

  it('refuses a device on a level that does not exist, and changes nothing', () => {
    const s = new EditorStore(wizardDesign({}));
    const one = Object.values(withElectrical(s.doc).entities).find((e): e is DeviceEntity => e.kind === 'device')!;
    expect(s.execute(setAutoDevices([{ ...one, levelId: 'nowhere' }])).ok).toBe(false);
    expect(devices(s)).toHaveLength(0);
  });
});
