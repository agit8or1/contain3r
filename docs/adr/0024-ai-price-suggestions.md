# ADR 0024 — AI providers, and an AI price check that only suggests

- Status: Accepted (owner request 2026-12-18, HANDOFF 0b: "AI for more accurate pricing").
  Builds the first part of HANDOFF item 3 (AI providers). Keeps ADR 0002: everything works
  without AI.
- Context: The owner wants AI to help price more accurately. Project rules: never invent prices,
  tell verified prices from estimates, no API charges without the owner's own key and consent
  (CLAUDE.md), off by default.
- Decision:
  1. **Providers.** Three connectors in Data Sources → AI providers: Anthropic (official SDK,
     structured JSON output against a schema, server-side fallback on supported models), OpenAI
     and Ollama through any OpenAI-compatible `/chat/completions` endpoint (JSON mode, then
     validated against the same schema). Model and server address are integration settings
     (Anthropic default `claude-opus-5-5`; the others have no default model). Keys are
     write-only encrypted credentials, as for every integration. Nothing retries (a retry may be
     billed twice).
  2. **Off three times over.** A review runs only when an administrator has (a) turned on *AI
     assistance* (`aiConsent`, off by default), (b) connected and enabled a provider, and (c) for a
     paid provider set a cost per request and a monthly budget and turned free-data-only mode
     off. AI integrations start `private-admin` even when free (Ollama): members need the
     `use-ai` grant. Each request is metered and budgeted like any provider request (purpose
     `ai`, migration 0007) and audited without its content.
  3. **Consent per check.** The panel says what is sent (item, quantity, product, supplier, pack
     price and its date, the ZIP) and to which provider and model; the person ticks it for each
     check. Never sent: the design, project name, people, addresses.
  4. **Suggestions, never prices.** The model may report, per line, *odd price*, *stale price*,
     *unit or pack*, *missing price* or *supplier page*. Findings are `ai-suggested` and cite the
     provider and model. The server re-checks them: only lines that were sent, plain text
     (control and direction characters removed), at most 3 per line and 100 in all, links only
     public `https` without credentials or ports; a *supplier page* without such a link is
     dropped. The lines are framed as data and the model is told to ignore instructions in them;
     whatever it returns is shown, never executed.
  5. **Pages are read by Contain3r, not the model.** Up to 5 suggested pages are read by the
     product-page reader (robots.txt honoured, SSRF-protected, metered as `import-url`). A page
     price is shown as *not recorded*; it becomes a price only through the product-page import,
     where a person reviews and records it.
- Consequences: The price check can point at problems but never changes a total. Nothing has
  been tested against a live provider (no key: CLAUDE.md forbids charges); the tests use
  recorded synthetic responses. The OpenAI-compatible base URL is administrator-set and may be a
  private address (a local Ollama): it is not passed through the public-page SSRF guard. Still
  open from item 3: one switch per AI feature, document extraction with evidence (acceptance
  ai-2).
