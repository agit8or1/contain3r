#!/usr/bin/env python3
"""Generates apps/api/src/suppliers/providers-researched.ts and docs/design/PROVIDER-RESEARCH.md
from docs/design/research/providers-2026-12-14.json (official pages checked 2026-12-14).
Implementation status is set here by hand and must stay honest: nothing is 'working' unless a
connector exists and was verified."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = {p['key']: p for p in json.load(open(os.path.join(ROOT, 'docs/design/research/providers-2026-12-14.json')))}

# key -> (group, implementation, note, cost class, paid, searchable)
M = {
 'lowes-developer-hub': ('retail', 'not-available', 'Lowe’s APIs are for approved commerce partners that sell Lowe’s products in their own storefronts; eligibility of a self-hosted estimating tool is not published. No connector until Lowe’s approves an account and its documentation is available to the account holder.', 'unknown', True, False),
 'home-depot-official': ('retail', 'not-available', 'No official Home Depot product or pricing API was found; its PunchOut (cXML) is for procurement suites. Use the SearchAPI connector, a Home Depot Pro quote, or price files instead.', 'unknown', True, False),
 'serpapi-home-depot': ('pricing', 'not-implemented', 'An alternative to SearchAPI with similar data; not implemented (SearchAPI is). Same terms caveats.', 'paid', True, False),
 'ferguson': ('retail', 'not-implemented', 'Ferguson offers PunchOut/EDI to account holders through procurement systems, not a public API. Use quotes and price files from your Ferguson account meanwhile.', 'contract', True, False),
 'hd-supply': ('retail', 'not-implemented', 'HD Supply offers eBusiness (PunchOut/EDI) to account holders; no public API documentation. Use quotes and price files.', 'contract', True, False),
 'grainger': ('retail', 'not-implemented', 'No public Grainger product/pricing API documentation was found; account-holder integrations (PunchOut/EDI) only. Use quotes and price files.', 'contract', True, False),
 'fastenal': ('retail', 'not-implemented', 'Fastenal offers EDI/PunchOut to account holders. Use quotes and price files.', 'contract', True, False),
 'builders-firstsource': ('local', 'not-available', 'No API; myBLDR is a customer portal. Use quotes and price files from your branch.', 'unknown', True, False),
 'alibaba-open-platform': ('retail', 'not-implemented', 'Alibaba’s Open Platform requires an approved developer app; product search is documented but a connector is not built.', 'unknown', True, False),
 'amazon-business-product-search': ('retail', 'not-implemented', 'Documented Product Search API (search, offers, prices for the business account) for approved Amazon Business accounts. A strong candidate for the next connector; it needs an approved account and application.', 'unknown', True, False),
 'nfrc-cpd': ('product-database', 'reference-only', 'NFRC’s Certified Products Directory has no API or bulk download. Look products up there and record the CPD number and ratings on the product with the page as evidence.', 'free', False, False),
 'florida-product-approval': ('product-database', 'reference-only', 'No API or bulk data. Look approvals up on floridabuilding.org and record the FL number on the product (certification “fl-product-approval”) with the approval document.', 'free', False, False),
 'miami-dade-noa': ('product-database', 'reference-only', 'No API or bulk data. Look NOAs up on the county site and record the NOA number and its PDF on the product.', 'free', False, False),
 'doe-ccms': ('product-database', 'not-implemented', 'Public per-product-group CSV downloads (water heaters, HVAC, faucets, fans …) suit a bulk import; a connector is planned. DOE states listing is not a compliance determination.', 'free', False, False),
 'cec-maedbs': ('product-database', 'reference-only', 'California appliance database: public search, no API found.', 'free', False, False),
 'ahri-directory': ('product-database', 'not-available', 'AHRI directory data is licensed for a fee; not used. Look ratings up on the public directory and record certificate numbers.', 'contract', True, False),
 'upcitemdb': ('product-database', 'not-implemented', 'Barcode (UPC/EAN) lookup with a small free trial quota; a connector is planned for barcode import. Licence is for the customer’s own operations only.', 'free-tier', False, False),
 'openai-api': ('ai', 'not-implemented', 'AI assistance (extraction, matching) is the next milestone. AI will never set prices or specifications; every suggestion keeps its evidence and needs a person’s approval.', 'paid', True, False),
 'anthropic-api': ('ai', 'not-implemented', 'As for OpenAI: planned for the AI milestone, off by default, administrator-funded unless a user adds their own key.', 'paid', True, False),
 'ollama': ('ai', 'not-implemented', 'Local models (no data leaves the server); planned for the AI milestone through its OpenAI-compatible endpoint.', 'free', False, False),
 'rsmeans-gordian': ('pricing', 'not-implemented', 'Licensed cost data (RSMeans Data Online); no public API. Usable only under a licence the owner buys.', 'contract', True, False),
 '1build': ('pricing', 'not-implemented', 'Construction cost data API billed per object returned; rates not published. Needs an account and agreement.', 'contract', True, False),
 'craftsman-national-estimator': ('pricing', 'not-implemented', 'National Estimator Cloud API for licensed users; not implemented.', 'paid', True, False),
 'buildzoom': ('pricing', 'not-implemented', 'Permit and contractor data, not material prices; access by request. Not implemented.', 'contract', True, False),
}

def ts(v):
    return json.dumps(v, ensure_ascii=False)

out = []
for key, (group, impl, note, cost, paid, searchable) in M.items():
    r = R[key]
    url = lambda u: u if isinstance(u, str) and u.startswith('https://') else None
    steps = []
    if impl in ('not-available', 'reference-only'):
        steps = [f'Open {r["docsUrl"] if url(r["docsUrl"]) else r["registrationUrl"]} to look products up.'] if (url(r['docsUrl']) or url(r['registrationUrl'])) else []
    else:
        if url(r['registrationUrl']): steps.append(f'Apply or register at {r["registrationUrl"]}.')
        if url(r['docsUrl']): steps.append(f'Documentation: {r["docsUrl"]}.')
        steps.append('Contain3r has no connector for this provider yet, so there is nothing to configure here; this page records what the provider offers.')
    entry = {
        'key': key, 'name': r['name'], 'group': group,
        'description': r['notes'][:600] if impl != 'not-implemented' else (r['notes'][:600]),
        'productsSupported': ', '.join(r['dataAvailable'][:6])[:400],
        'dataAvailable': r['dataAvailable'][:10],
        'prices': 'yes' if r['pricesAvailable'] is True else 'no' if r['pricesAvailable'] is False else 'unconfirmed',
        'availability': 'yes' if r['availabilityInventory'] is True else 'no' if r['availabilityInventory'] is False else 'unconfirmed',
        'account': r['accountRequirements'][:500],
        'cost': cost, 'costDetail': (r['cost'] + ('' if r['freeTier'] in ('', 'unconfirmed', None) else f' Free tier: {r["freeTier"]}'))[:500],
        **({'registrationUrl': url(r['registrationUrl'])} if url(r['registrationUrl']) else {}),
        **({'docsUrl': url(r['docsUrl'])} if url(r['docsUrl']) else {}),
        **({'termsUrl': url(r['termsUrl'])} if url(r['termsUrl']) else {}),
        'steps': steps, 'credentials': [],
        'geographic': r['geographicCoverage'][:300],
        'storage': r['storageRedistributionRestrictions'][:500],
        'attribution': r['attributionRequirements'][:300],
        'complexity': r['integrationComplexity'] if r['integrationComplexity'] in ('low','medium','high') else 'high',
        'implementation': impl, 'implementationNote': note,
        'searchable': searchable, 'paid': paid,
        'troubleshooting': [],
        'checkedOn': '2026-12-14',
    }
    out.append(entry)

with open(os.path.join(ROOT, 'apps/api/src/suppliers/providers-researched.ts'), 'w') as f:
    f.write('// GENERATED by scripts/gen-providers.py from docs/design/research/providers-2026-12-14.json. Do not edit by hand.\n')
    f.write("import type { Provider } from './providers.js';\n\n")
    f.write('export const RESEARCHED: Provider[] = ' + json.dumps(out, ensure_ascii=False, indent=2) + ';\n')

lines = ['# Provider research, 2026-12-14', '',
 'Official pages of each provider were read on 2026-12-14 (HTTP status recorded; "unconfirmed" where a page could not be read or did not say). '
 'Source data: [research/providers-2026-12-14.json](research/providers-2026-12-14.json); generated by `scripts/gen-providers.py`, '
 'which also feeds the provider screens in Settings → Data Sources & Integrations.', '',
 '| Provider | API access | Contain3r status | Cost (as published) | Prices | Storage / redistribution |', '|---|---|---|---|---|---|']
impl_of = {k: v[1] for k, v in M.items()}
impl_of.update({'searchapi-home-depot': 'awaiting-credentials (connector built)', 'energy-star-open-data': 'working (live search and import)'})
for k, r in R.items():
    lines.append(f"| [{r['name']}]({r['docsUrl'] if str(r['docsUrl']).startswith('https://') else r['registrationUrl'] if str(r['registrationUrl']).startswith('https://') else ''}) | {r['apiAvailable']} | {impl_of.get(k, '—')} | {r['cost'][:140].replace('|','/')} | {r['pricesAvailable']} | {r['storageRedistributionRestrictions'][:140].replace('|','/')} |")
lines += ['', '## Sources read', '']
for k, r in R.items():
    lines.append(f"- **{r['name']}**: " + ', '.join(f'<{s}>' for s in r['sources'][:6]))
open(os.path.join(ROOT, 'docs/design/PROVIDER-RESEARCH.md'), 'w').write('\n'.join(lines) + '\n')
print(len(out), 'providers generated')
