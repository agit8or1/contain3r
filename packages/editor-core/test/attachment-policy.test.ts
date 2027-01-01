/** The policy for fixing things to the containers (directive of 2026-12-31, section 6). */
import { describe, expect, it } from 'vitest';
import { ATTACHMENT_POLICY_IDS, ATTACHMENT_TRADE_IDS, freeOfShell, parseDesignFile, presetDesign, sampleDesign, serializeDesignV4, starterRoofing, type AttachmentPolicyKind, type Design } from '@contain3r/model/v4';
import { atSteel, backingPlaces, computeTakeoffV2, policyCounts, policyRegister, shellOthers, shellSurvey, withElectrical } from '@contain3r/engine';
import { constructionReport } from '@contain3r/reports';
import { EditorStore, setAttachmentPolicy, setShellException } from '../src/index.js';

const home = (): Design => ({ ...withElectrical(sampleDesign('two-bedroom')!), insulation: structuredClone(presetDesign('A')), roofing: { ...starterRoofing(), system: 'standing-seam' } });
const under = (d: Design, kind: AttachmentPolicyKind): Design => ({ ...d, attachmentPolicy: { kind } });
const screwed = (d: Design) => shellSurvey(d)!.attachments.filter((a) => a.held === 'shell-fastened');
const printed = (d: Design) => JSON.stringify(constructionReport({ project: { name: 'x', revision: 1, appVersion: '1' }, at: new Date('2027-01-01T00:00:00Z'), doc: d, takeoff: computeTakeoffV2(d), prices: null }, { prices: false, sections: ['insulation'] }));
const support = (d: Design) => shellOthers(d).find((x) => x.id === 'support.plumbing-supports')!;

describe('policy for fixing to the containers', () => {
  it('a project without one is checked as before: the same as no incidental penetrations', () => {
    const d = home();
    expect(screwed(d).length).toBeGreaterThan(0);
    expect(shellSurvey(under(d, 'no-incidental'))!.attachments).toEqual(shellSurvey(d)!.attachments);
    expect(shellOthers(d).some((x) => x.area === 'support')).toBe(false);
  });
  it('says what may go into the steel, trade by trade', () => {
    const d = home();
    expect(new Set(screwed(d).map((a) => a.state))).toEqual(new Set(['failed']));
    const open = screwed(under(d, 'conventional'));
    expect(new Set(open.map((a) => a.state))).toEqual(new Set(['unverified']));
    expect(open[0]!.text).toMatch(/allows.*not documented/);
    for (const a of screwed(under(d, 'minimize'))) expect(a.state).toBe(a.trades.every((t) => t.endsWith('framing')) ? 'unverified' : 'failed');
    const roof = (k: AttachmentPolicyKind) => shellOthers(under(d, k)).find((x) => x.id === 'roof.covering')!.state;
    expect([roof('conventional'), roof('minimize'), roof('strict')]).toEqual(['unverified', 'failed', 'failed']);
    const own = { ...d, attachmentPolicy: { kind: 'custom' as const, rules: { roofing: 'allowed' as const } } };
    expect(shellOthers(own).find((x) => x.id === 'roof.covering')!.state).toBe('unverified');
    expect(new Set(screwed(own).map((a) => a.state))).toEqual(new Set(['failed']));
  });
  it('a reviewed exception counts, but not under strict preservation', () => {
    const s = new EditorStore(home());
    const a = screwed(s.doc)[0]!;
    expect(s.execute(setShellException(a.systemId, a.layerId, { location: 'north wall', reason: 'no other way', sealing: 'S-1', corrosion: 'S-2', reviewedBy: 'J. Doe' })).ok).toBe(true);
    const state = (k: AttachmentPolicyKind) => shellSurvey(under(s.doc, k))!.attachments.filter((x) => x.layerId === a.layerId && x.systemId === a.systemId && x.held === 'shell-fastened').map((x) => x.state);
    expect(new Set(state('no-incidental'))).toEqual(new Set(['verified']));
    expect(new Set(state('strict'))).toEqual(new Set(['failed']));
  });
  it('no policy makes glue count without its approval', () => {
    const d = home();
    const glued = freeOfShell(d.insulation!);
    for (const s of Object.values(glued.systems)) for (const l of s.layers) if (l.held) l.held = 'shell-bonded';
    for (const k of ATTACHMENT_POLICY_IDS) {
      const all = shellSurvey({ ...under(d, k), insulation: glued })!.attachments.filter((a) => a.held === 'shell-bonded');
      expect(all.length).toBeGreaterThan(0);
      for (const a of all) expect(a.state).toBe('failed');
      expect(support({ ...d, attachmentPolicy: { kind: k, supports: { 'plumbing-supports': { held: 'shell-bonded' } } } }).state).toBe('failed');
    }
  });
  it('changes what is accepted and nothing that is built: same quantities, and screws are still told as screws', () => {
    const d = home();
    const lines = (x: Design) => computeTakeoffV2(x).records.map((r) => [r.itemKey, r.required]);
    const places = (x: Design) => backingPlaces(x).map((p) => p.text);
    for (const k of ATTACHMENT_POLICY_IDS) {
      expect(lines(under(d, k))).toEqual(lines(d));
      expect(places(under(d, k))).toEqual(places(d));
      expect(shellSurvey(under(d, k))!.attachments.filter(atSteel).length).toBe(shellSurvey(d)!.attachments.filter(atSteel).length);
    }
  });
  it('pipes and cables are asked for, and documented only by what was entered', () => {
    const d = home();
    const at = (kind: AttachmentPolicyKind, s?: object) => support({ ...d, attachmentPolicy: { kind, ...(s ? { supports: { 'plumbing-supports': s as never } } : {}) } }).state;
    expect(at('conventional')).toBe('unverified');
    expect(at('conventional', { held: 'framing' })).toBe('unverified');
    expect(at('conventional', { held: 'framing', document: 'P-3' })).toBe('verified');
    const full = { held: 'shell-fastened', document: 'P-3', reviewedBy: 'J. Doe' };
    expect([at('no-incidental', { held: 'shell-fastened', document: 'P-3' }), at('no-incidental', full), at('strict', full)]).toEqual(['failed', 'verified', 'failed']);
  });
  it('the register has every trade; the counts follow the policy; the schedules print it once it is chosen', () => {
    const d = under(home(), 'minimize');
    expect(policyRegister(d).map((r) => r.trade)).toEqual(ATTACHMENT_TRADE_IDS);
    expect(policyCounts(under(d, 'conventional')).failed).toBeLessThan(policyCounts(under(d, 'strict')).failed);
    expect(printed(d)).toContain('Minimize penetrations'.toLowerCase());
    expect(printed(home())).not.toContain('Policy of this project');
  });
  it('is kept in the file and undone in one step; what cannot be read is left out and named', () => {
    const s = new EditorStore(home());
    const policy = { kind: 'custom' as const, rules: { siding: 'allowed' as const }, supports: { 'plumbing-supports': { held: 'framing' as const, document: 'P-3' } } };
    expect(s.execute(setAttachmentPolicy(policy)).ok).toBe(true);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.attachmentPolicy).toEqual(policy);
    for (const bad of [{ kind: 'glue' }, { kind: 'custom', rules: { siding: 'maybe' } }, { kind: 'custom', rules: { constructor: 'never' } }]) {
      expect(s.execute(setAttachmentPolicy(bad as never)).ok).toBe(false);
      const file = JSON.parse(serializeDesignV4(s.doc));
      (file.design ?? file).attachmentPolicy = bad;
      const r = parseDesignFile(JSON.stringify(file));
      expect(r.ok && r.design.attachmentPolicy).toBeUndefined();
      expect(JSON.stringify(r)).toContain('attachmentPolicy');
    }
    s.undo();
    expect(s.doc.attachmentPolicy).toBeUndefined();
  });
});
