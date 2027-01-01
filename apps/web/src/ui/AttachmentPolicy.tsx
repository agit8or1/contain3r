/** What may go into the container steel in this project. A choice changes what the checks accept, never how anything is fixed. */
import { useMemo, useState } from 'react';
import {
  ATTACHMENT_POLICIES, ATTACHMENT_POLICY_IDS, ATTACHMENT_RULES, ATTACHMENT_TEXT_LENGTH, ATTACHMENT_TRADES, ATTACHMENT_TRADE_IDS, DEFAULT_ATTACHMENT_POLICY, HOLD_LABELS, SUPPORT_TRADES, attachmentRule,
  type AttachmentPolicy, type AttachmentPolicyKind, type AttachmentRule, type Design, type LayerHold, type SupportTrade, type TradeSupport,
} from '@contain3r/model/v4';
import { policyCounts, policyRegister } from '@contain3r/engine';
import { setAttachmentPolicy } from '@contain3r/editor-core';

const RULE_WORDS: Readonly<Record<AttachmentRule, string>> = { allowed: 'May go into the steel', reviewed: 'Only with a reviewed exception', never: 'Never into the steel' };
const STATE_WORDS = { verified: 'documented', failed: 'failed', unverified: 'not verified', 'not-applicable': 'nothing yet' } as const;

export function PolicyPart({ doc, run }: { doc: Design; run: (m: ReturnType<typeof setAttachmentPolicy>) => void }) {
  const [compare, setCompare] = useState(false);
  const p = doc.attachmentPolicy;
  const kind = p?.kind ?? DEFAULT_ATTACHMENT_POLICY;
  const now = useMemo(() => policyCounts(doc), [doc]);
  const rows = useMemo(() => policyRegister(doc), [doc]);
  const each = useMemo(() => (compare ? ATTACHMENT_POLICY_IDS.filter((k) => k !== 'custom').map((k) => ({ k, n: policyCounts({ ...doc, attachmentPolicy: { ...doc.attachmentPolicy, kind: k } }) })) : []), [doc, compare]);
  if (!Object.values(doc.entities).some((e) => e.kind === 'container')) return null;
  // one's own policy starts from the rules in force, so that choosing it changes nothing by itself
  const choose = (k: AttachmentPolicyKind) => run(setAttachmentPolicy({ kind: k, ...(p?.supports ? { supports: p.supports } : {}), ...(k === 'custom' ? { rules: Object.fromEntries(ATTACHMENT_TRADE_IDS.map((t) => [t, attachmentRule(p, t)])) } : {}) }));
  const base: AttachmentPolicy = p ?? { kind };
  const support = (t: SupportTrade, s: TradeSupport | null) => {
    const next = { ...base.supports };
    if (s) next[t] = s;
    else delete next[t];
    run(setAttachmentPolicy({ kind: base.kind, ...(base.rules ? { rules: base.rules } : {}), ...(Object.keys(next).length ? { supports: next } : {}) }));
  };
  return (
    <div id="attachment-policy" data-policy={kind}>
      <h3>What may be fixed to the containers</h3>
      <label>
        Policy{' '}
        <select aria-label="Policy for fixing to the containers" value={kind} onChange={(e) => choose(e.target.value as AttachmentPolicyKind)}>
          {ATTACHMENT_POLICY_IDS.map((k) => (
            <option key={k} value={k}>
              {ATTACHMENT_POLICIES[k].label}
            </option>
          ))}
        </select>
      </label>
      <p>{ATTACHMENT_POLICIES[kind].text}</p>
      <p data-role="policy-counts">
        With it, {now.failed} failed and {now.unverified} not verified.
      </p>
      <p className="fine">The policy changes what the checks accept, not how anything is fixed. Glue never counts without an approval. Openings and holes made on purpose keep their own record. It is no engineer’s approval.</p>
      {compare ? (
        <table className="qty" id="policy-compare">
          <thead>
            <tr>
              <th>This design under</th>
              <th>Failed</th>
              <th>Not verified</th>
            </tr>
          </thead>
          <tbody>
            {each.map(({ k, n }) => (
              <tr key={k} data-policy-row={k}>
                <td>{ATTACHMENT_POLICIES[k].label}</td>
                <td className="n">{n.failed}</td>
                <td className="n">{n.unverified}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <button className="btn small" id="btn-policy-compare" onClick={() => setCompare(true)}>
          Compare the policies for this design
        </button>
      )}
      {p && (
        <>
          <ul id="policy-trades">
            {rows.map((r) => (
              <li key={r.trade} data-trade={r.trade} data-state={r.state}>
                <b>{r.label}</b>: {STATE_WORDS[r.state]}{' '}
                {kind === 'custom' ? (
                  <select aria-label={`${r.label}: rule`} value={r.rule} onChange={(e) => run(setAttachmentPolicy({ ...p, rules: { ...p.rules, [r.trade]: e.target.value as AttachmentRule } }))}>
                    {(Object.keys(ATTACHMENT_RULES) as AttachmentRule[]).map((x) => (
                      <option key={x} value={x}>
                        {RULE_WORDS[x]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="fine">{RULE_WORDS[r.rule]}</span>
                )}
              </li>
            ))}
          </ul>
          {SUPPORT_TRADES.map((t) => {
            const s = p.supports?.[t];
            return (
              <div key={t} data-support={t}>
                <label>
                  {ATTACHMENT_TRADES[t]}{' '}
                  <select aria-label={`${ATTACHMENT_TRADES[t]}: how they are held`} value={s?.held ?? ''} onChange={(e) => support(t, e.target.value ? { ...s, held: e.target.value as LayerHold } : null)}>
                    <option value="">Not decided</option>
                    {(Object.keys(HOLD_LABELS) as LayerHold[]).map((h) => (
                      <option key={h} value={h}>
                        {HOLD_LABELS[h]}
                      </option>
                    ))}
                  </select>
                </label>
                {s &&
                  ([['document', 'Document'], ['reviewedBy', 'Reviewed by']] as const)
                    .filter(([k]) => k === 'document' || s.held === 'shell-fastened')
                    .map(([k, label]) => (
                      <label key={k}>
                        {label}{' '}
                        <input
                          aria-label={`${ATTACHMENT_TRADES[t]}: ${label.toLowerCase()}`}
                          maxLength={ATTACHMENT_TEXT_LENGTH}
                          key={s[k] ?? ''}
                          defaultValue={s[k] ?? ''}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v === (s[k] ?? '')) return;
                            const { [k]: _old, ...rest } = s;
                            void _old;
                            support(t, v ? { ...rest, [k]: v } : rest);
                          }}
                        />
                      </label>
                    ))}
              </div>
            );
          })}
          <button className="btn small" id="btn-policy-clear" onClick={() => run(setAttachmentPolicy(null))}>
            Back to the rule of the program
          </button>
        </>
      )}
    </div>
  );
}
