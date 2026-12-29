# Changelog

## 0.7.1 — 2026-12-29

- Add runnable offline synthetic example [`examples/long-doc-team-reconciliation/`](examples/long-doc-team-reconciliation/) for a fictional 3-member long-document processing team on `example.com`: independent keys and spending limits sharing a main wallet, minimal calls over Chat Completions, Responses and Anthropic Messages, `X-Request-ID` ↔ `PlatformBilledRequest` reconciliation fields, a non-forged `null`-field commercial-invoice checklist, and 401/402/429 troubleshooting. Standard-library Python local Mock by default (zero model spend); live calls require explicit opt-in flags and are excluded from tests/CI; linked from README, `INTEGRATIONS.md` and `index.md` and covered by offline unit tests in CI.

## 0.7.0 — 2026-12-28

- Expand no-request troubleshooting in existing tabs without adding pages: add `api` (HTTP API / cURL / SDK) and `claude-code` clients and a shared `incompatible` symptom (400, capability/tool errors, budget exhaustion, protocol parameter mismatch) alongside existing 401/404, rate/balance and client-only symptoms; allowlisted `?client=api|claude-code` and `symptom=incompatible` deep links.
- Show protocol-specific output-budget suggestions under generated configs and include an explicit bounded `1024` default output budget in minimal Chat (`max_tokens`), Responses (`max_output_tokens`) and Messages examples.
- Add failure-result guidance actions in the diagnostics tab: failed checks now offer a one-click jump to the matching troubleshooting checklist plus links to the relevant guide and, by status/protocol, the console keys page, live billing page (for 402 current payment options) or live model catalog (for 404).
- Update existing static guides (no new pages; sitemap stays at 11 URLs): add missing minimal Responses curl example and direct 401/404/incompatible checklist links to the three-protocol guide; add troubleshooting links and budget parameter advice to the quick-start guide; refresh payment availability in the pricing comparison guide to official public terms (Stripe new top-up orders paused; use Antom Checkout or other currently available methods, existing balance unaffected).

## 0.6.0 — 2026-12-25

- Add OpenCode client configuration generator (`opencode.json` using `@ai-sdk/openai-compatible`, explicit top-level `model` as `provider/model-id` to avoid fallback to OpenCode's built-in default model, and `{env:VAR}` key references without inline secrets) plus bilingual OpenCode troubleshooting checklists (`?client=opencode` preselection) and guide links.
- Improve no-network free preflight: strip pasted generation endpoint suffixes (`/chat/completions`, `/responses`, `/messages`) from Base URLs and write the cleaned URL back, reject whitespace/URL-shaped model IDs before network calls, and flag typed model IDs absent from an already-loaded `/models` catalog.
- Give specific 401 (key rejected) / 403 (permission) / 404 (Base URL path) messages for custom model-list loading, all without model generation requests.
- Add bilingual static quick-start guide (`guides/first-success-quickstart/` and Chinese counterpart) with free `GET /v1/models` verification, minimal Claude Code/Codex/OpenCode and three-protocol examples, and a first-failure cheat sheet; add allowlisted `config_client` URL parameter to preselect the config generator and link the new guide from sitemap (11 URLs), `llms.txt`, `index.md` and README.

## 0.5.1 — 2026-12-25

- Align three-protocol conversion guide and integration docs with HeFu's official `/docs#docs-protocols` contract (version `2fe68a26`): HK recommended `https://api.hefu.hk/v1` with `https://hefu.hk/v1` equivalent alias, Anthropic Base URL without trailing `/v1`, `api_mode` (native/display preference) vs OAuth `api_modes` (platform-allowed client protocols) semantics, and Anthropic 400 errors now including `code`/`param` fields (`capability_not_supported`, `tools`).

## 0.5.0 — 2026-12-25

- Enable Anthropic Messages checks for custom OpenAI/Anthropic-compatible endpoints (alongside Chat Completions and Responses), sending both `x-api-key` and `Authorization: Bearer` with `anthropic-version: 2023-06-01` for broader gateway compatibility, with unit and browser coverage.
- Surface protocol compatibility defaults and conversion guidance via the verified three-protocol conversion guide.

## 0.4.4 — 2026-12-25

- Add bilingual static guide [Three-protocol conversion](https://hefu.hk/api-doctor/guides/three-protocol-conversion/) (`/api-doctor/guides/three-protocol-conversion/` and Chinese counterpart) based on live 2026-12-25 production probes: cross-family conversion across Chat Completions, Responses and Anthropic Messages (text, function tools and SSE formats), default field compatibility (`max_tokens` optional on `/v1/messages`, interchangeable `x-api-key`/`Bearer` auth, `max_completion_tokens` priority, Chat small-budget protection vs native Responses minimum 16), and explicit capability and parameter boundaries.
- Refresh the pricing comparison guide snapshot to 2026-12-25 catalog counts (130 total / 107 comparable at official list ratio 1.0) with updated trial-credit terms, official public invite and partner program facts and links to server-rendered model detail pages.
- Make Playwright webServer ports configurable via `E2E_APP_PORT` and `E2E_MEASUREMENT_PORT` so local runs do not collide with other local servers.

## 0.4.3 — 2026-12-24

- Add bilingual static comparison guide [AI API gateway pricing compared](https://hefu.hk/api-doctor/guides/ai-api-gateway-pricing-comparison/) (`/api-doctor/guides/ai-api-gateway-pricing-comparison/` and Chinese counterpart) with verified 2026-12-24 per-token catalog rates, gateway top-up fee comparison, trial-credit terms stated plainly, FAQ structured data, UTM-tagged links to live model catalog and cross-links to related guides.
- Add the new pages to `sitemap.xml` (with hreflang alternates), `llms.txt`, `index.md` and the sources sections of all four existing guides.

## 0.4.2 — 2026-12-20

- Document the HeFu platform's production acceptance results (2026-12-20) in [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md): HK two rounds 15/15 and CN (`glm-5.3`) 15/15 across model discovery, OpenAI Chat Completions (including the `max_completion_tokens` alias), OpenAI Responses (including `instructions`), Anthropic Messages, OAuth PKCE S256 and the ext API, with a protocol-level client coverage table and explicit boundaries against claiming per-client GUI or advanced-feature compatibility.
- Surface the verified compatibility scope and boundaries in the README and the Markdown product overview (`index.md`), in English and Simplified Chinese.

## 0.4.1 — 2026-12-20

- Reposition README and the Markdown product overview for the target audience: multi-model developers, agent and coding-tool users, and small AI SaaS or tool teams standardizing on one base URL, one API key and one balance; state explicitly who the tool is not for and avoid price-first framing.
- Add a Client integrations section and [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) with minimal runnable Chat Completions, Responses and Anthropic Messages examples against `https://hefu.hk/v1`, a factual OpenAI-compatible field mapping for Codex CLI, Claude Code, Cline, Continue, Roo Code, Cherry Studio, Chatbox, NextChat, LobeChat, Open WebUI and n8n, and explicit boundaries against claiming untested streaming, tool-calling or multimodal compatibility.
- Link the HeFu API docs, HeFu Console and integration examples from the README and product overview for main-site interlinking.

## 0.4.0 — 2026-12-03

- Add optional GA4 and Google Ads measurement for explicitly configured official builds; self-hosted builds remain measurement-free by default.
- Require affirmative consent before loading one shared Google tag, honor DNT/GPC, keep ad personalization and Google signals off, and provide footer controls to review or revoke consent.
- Allowlist campaign attribution parameters so OAuth callback codes, state, tokens and arbitrary query values never enter measurement page URLs.
- Add privacy-safe OAuth-start, diagnostic-outcome and configuration-copy events without model IDs, endpoint URLs, credentials, prompts, outputs, errors or cost data.
- Add bilingual privacy disclosures, visible FAQ/schema content and unit/browser coverage for consent, revocation, cookies, script deduplication and mobile layout.

## 0.3.0 — 2026-11-27

- Add no-request Codex CLI and n8n troubleshooting for 404, authentication, rate-limit and client-only failures in English and Simplified Chinese.
- Add n8n OpenAI credential and Chat Model configuration guidance with Chat/Responses selection and retry-cost warnings.
- Add four crawlable static troubleshooting guides with canonical, hreflang, Open Graph and TechArticle/FAQ structured data.
- Add guide links to the workspace, sitemap, `llms.txt` and Markdown product overview; preserve explicit billing confirmation and existing diagnostic behavior.
- Add unit and browser coverage for localized checklists, n8n configuration, guide metadata, static assets and no-request behavior.

## 0.2.2 — 2026-11-25

- Refocus the hero and bilingual interface copy on direct user outcomes, with a smaller 36/26 px display hierarchy.
- Add concise product FAQs, bilingual dynamic metadata and clearer capability, billing and privacy explanations.
- Add SoftwareApplication and FAQ structured data, a 1200×630 social sharing image and richer Open Graph/Twitter metadata.
- Add an `llms.txt` index and a Markdown product overview for answer engines and coding agents.
- Add browser checks for discovery metadata, structured-data/content consistency and bilingual summaries.

## 0.2.1 — 2026-11-25

- Refine the visual hierarchy with smaller display and interface typography, tighter spacing and quieter surfaces.
- Combine connection and protocol setup into one compact workspace and reduce the empty-result footprint.
- Keep connection choices side by side on mobile while preserving touch-sized controls and overflow-free layouts.
- Add browser regression checks for desktop and mobile information density.

## 0.2.0 — 2026-11-25

- Add custom-endpoint model discovery, Responses checks and keyless loopback support with an Ollama preset.
- Add free local setup validation and protocol choices constrained by authorized model capabilities.
- Carry verified model and protocol settings directly into compatible client configuration.
- Validate non-empty protocol response structures and distinguish Responses output-budget exhaustion from incompatibility.
- Exclude raw provider error text from results and reports; add a specific 60-second timeout result.
- Add ten-minute OAuth callback expiry, model reload and empty states, mobile result scrolling and safer copy fallback.
- Add attributed HeFu links, public source links and a mocked release demonstration.

## 0.1.1 — 2026-11-25

- Add canonical and Open Graph metadata, crawler-readable fallback content and a standalone sitemap.
- Add `api-doctor` UTM attribution to OAuth registration and activation paths.
- Clear OAuth callback parameters on the current origin for compatible self-hosted deployments.

## 0.1.0 — 2026-11-24

Initial validation release:

- HeFu OAuth authorization code flow with PKCE S256 and minimal scopes.
- Authorized model catalog and bounded Chat Completions, Responses and Anthropic Messages diagnostics.
- Basic custom OpenAI-compatible Chat Completions diagnostics.
- Codex CLI, Claude Code, Cline, cURL, Python and Node.js configuration generator.
- Explicit per-request billing confirmation and list-price estimate where available.
- Sanitized JSON report with an allowlisted schema.
- English and Simplified Chinese responsive interface.
- Unit and local Chromium browser tests with all external calls mocked.
