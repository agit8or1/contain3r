/**
 * Every appliance and unit that needs a connection, with what is known about it and what is not (owner's directive
 * of 2026-12-27, section 9). The plan check, the plans, the plumbing schedule and the costs read this one list, so
 * none of them can call an appliance connected while another says that it is not. Nothing about a product is guessed.
 */
import { inText, DEVICE_DEFS, ENERGIES, FURNITURE_DEFS, deviceDef, energyUse, waterHeaterDef, type Design, type DeviceEntity, type DeviceType, type Energy, type FurnitureEntity } from '@contain3r/model/v4';
import { circuits, roomOf } from './electrical.js';
import { PLUMBING_NEEDS } from './plumbing.js';
import { designSnapshot } from './snapshot.js';

export interface Equipment {
  id: string;
  label: string;
  levelId: string;
  place: string;
  /** undecided: it comes as electric and as gas, and the design does not say which */
  energy: Energy | 'undecided';
  /** the circuit drawn for it; null when there is none */
  supply: { circuit: string; amps: number; volts: 120 | 240; device: DeviceType } | null;
  water: string[];
  /** where its air goes; null when it needs none that the program knows of */
  air: string | null;
  /** what is not settled besides the product's own ratings and clearances, which are never known here */
  open: string[];
  /** the supply drawn does not fit the energy chosen */
  mismatch: boolean;
}
/** within reach of a cord or connection, mm */
const REACH_MM = 1200;
/** furniture that is equipment, and the device that feeds it when it is electric */
const FED: Readonly<Record<string, DeviceType>> = { stove: 'outletRange', dryer: 'outletDryer', waterHeater: 'connection240', hvac: 'connection240', sauna: 'connection240', fridge: 'outletAppliance', dishwasher: 'outletAppliance', washer: 'outletAppliance' };
const DEVICES: ReadonlySet<string> = new Set<DeviceType>(['tanklessHeater', 'heatPump', 'miniSplit', 'rangeHood', 'exhaustFan', 'freshAir']);
/** units fed by the outdoor unit they belong to, on most products */
const AIR: Readonly<Record<string, string>> = { dryer: 'Vent to outdoors', rangeHood: 'Duct to outdoors', exhaustFan: 'Duct to outdoors', freshAir: 'Two ducts to outdoors, and ducts to the rooms' };
/** fixed equipment that an electrician gives a means of disconnection */
const DISCONNECT: ReadonlySet<string> = new Set(['tanklessHeater', 'waterHeater', 'heatPump', 'hvac', 'sauna']);

export function equipment(d: Design): Equipment[] {
  const all = Object.values(d.entities);
  const devices = all.filter((e): e is DeviceEntity => e.kind === 'device');
  const by = new Map(circuits(d).filter((c) => c.name !== 'Unassigned').flatMap((c) => c.devices.map((e) => [e.id, c] as const)));
  const rooms = designSnapshot(d).rooms;
  const names = new Map(rooms.map((r) => [r.room.key, r.name]));
  const plain = rooms.map((r) => r.room);
  const supplyOf = (e: DeviceEntity): Equipment['supply'] => {
    const c = by.get(e.id);
    return c ? { circuit: c.name, amps: c.amps, volts: c.poles === 2 ? 240 : 120, device: e.type } : null;
  };
  const feeds = (f: FurnitureEntity): DeviceEntity | null => {
    const def = FURNITURE_DEFS[f.type];
    const turned = f.rot === 90 || f.rot === 270;
    const [w, h] = turned ? [def.depthMm, def.widthMm] : [def.widthMm, def.depthMm];
    const off = (e: DeviceEntity) => Math.max(Math.abs(e.cx - f.cx) - w / 2, Math.abs(e.cy - f.cy) - h / 2, 0);
    const near = devices.filter((e) => e.levelId === f.levelId && (deviceDef(e.type).group === 'outlet' || e.type === 'connection240') && e.type !== 'network' && off(e) <= REACH_MM);
    // its own kind first, then the nearest
    return near.sort((a, b) => Number(b.type === FED[f.type]) - Number(a.type === FED[f.type]) || off(a) - off(b))[0] ?? null;
  };
  return all.flatMap((e): Equipment[] => {
    const f = e.kind === 'furniture' && FED[e.type] ? e : null;
    const u = e.kind === 'device' && DEVICES.has(e.type) ? e : null;
    if (!f && !u) return [];
    const type = (f ?? u)!.type as string;
    const use = energyUse(type);
    const energy = use ? (d.energy?.[use] ?? 'undecided') : 'electric';
    const from = f ? feeds(f) : u;
    const supply = from ? supplyOf(from) : null;
    const heavy = supply?.volts === 240;
    const needs = PLUMBING_NEEDS[(type === 'tanklessHeater' ? 'waterHeater' : type) as keyof typeof PLUMBING_NEEDS];
    // an indoor unit is on the circuit of its outdoor unit, or on one of its own: the maker says which
    const fedElsewhere = type === 'miniSplit';
    const kind = use === 'water' ? waterHeaterDef(d.waterHeater) : null;
    const mismatch = !!use && (energy === 'gas' ? heavy : energy === 'electric' ? !!supply && !heavy : false);
    const open = [
      ...(energy === 'undecided' ? ['electric or gas'] : []),
      ...(mismatch ? [energy === 'gas' ? 'a 240 V circuit is drawn, and gas is chosen: lay out electrical again' : 'only an ordinary outlet is drawn, and an electric one needs its own 240 V circuit'] : []),
      ...(!supply && !fedElsewhere ? [energy === 'gas' ? 'the outlet its controls may need' : energy === 'electric' ? 'its circuit: breaker and wire follow from its data plate' : 'its circuit'] : []),
      ...(energy === 'gas' ? ['gas pipe and its size', 'vent and air for burning'] : []),
      ...(fedElsewhere ? ['how it is fed: from its outdoor unit or by itself'] : []),
      ...(DISCONNECT.has(type) ? ['where it is switched off'] : []),
      ...(kind && d.waterHeater !== 'other' && kind.tankless !== (type === 'tanklessHeater') ? [kind.tankless ? 'a tank is drawn, and one without a tank is chosen: put the wall-hung one in its place' : 'a wall-hung one is drawn, and one with a tank is chosen: put the tank in its place'] : []),
      ...(kind?.open ?? []),
      ...(kind?.condensate === 'some' ? ['whether it makes condensate, and where that drains'] : []),
    ];
    return [{
      id: e.id,
      label: `${f ? FURNITURE_DEFS[f.type].label : DEVICE_DEFS[u!.type].label}${kind ? ` (${inText(kind.label)})` : ''}`,
      levelId: e.levelId,
      place: type === 'heatPump' ? 'Outdoors' : names.get(roomOf(plain, e.levelId, { x: (f ?? u)!.cx, y: (f ?? u)!.cy })?.key ?? '') ?? 'Outdoors',
      energy,
      supply,
      water: needs ? [...(needs.cold ? ['cold'] : []), ...(needs.hot ? ['hot'] : []), ...(needs.drainIn ? ['drain'] : [])] : [],
      air: kind ? kind.air : energy === 'gas' && use === 'water' ? 'Flue or sealed vent, by the product' : (AIR[type] ?? null),
      open,
      mismatch,
    }];
  });
}
export const energyLabel = (e: Equipment['energy']) => (e === 'undecided' ? 'Not chosen' : ENERGIES[e]);
