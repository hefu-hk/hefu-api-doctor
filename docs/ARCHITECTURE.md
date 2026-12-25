# Architecture and trust boundaries

## Components

- Standalone React + TypeScript static SPA, built by Vite at `/api-doctor/`.
- Crawlable static Codex and n8n guides in English and Simplified Chinese, with canonical and hreflang metadata.
- Main HeFu OAuth authorization server and public ext API, unchanged.
- Independent versioned static release directory in the existing frontend volume.
- No API Doctor server, database, service worker or persistent credential store. Measurement is absent by default and opt-in only in explicitly configured official builds.

## OAuth flow

1. The browser generates a random state and PKCE S256 verifier/challenge.
2. Only the transaction is stored in `sessionStorage` so it survives the authorization redirect.
3. The user authorizes `ext_api` and `ext_models:read` on the main site.
4. The callback validates state before exchanging the one-time code.
5. The token request contains the verifier and no client secret.
6. Access and refresh tokens remain in JavaScript page memory. Leaving or reloading requires authorization again.
7. The authorization code and transaction are removed from the URL and session storage. Callback transactions expire after ten minutes.

## No-request troubleshooting and guides

- Client and symptom choices come from allowlisted values and select a local bilingual checklist. They never initiate network requests or claim that an endpoint was tested.
- Only allowlisted non-sensitive `client` and `symptom` query parameters preselect the troubleshooting view, and allowlisted `config_client` preselects a client in the config generator. Endpoint URLs, credentials, prompts and outputs are never accepted in guide links.
- Static guides contain configuration examples and safety boundaries but no executable scripts, trackers or credential collection.

## Model discovery and setup validation

- HeFu models come from the authorized ext model list. Protocol choices use each model's advertised `api_modes` to avoid known-incompatible live requests.
- Custom model discovery runs only after an explicit click and sends one `GET /models` request directly to the entered base URL.
- Custom model IDs remain in page memory and are offered through a native datalist; manual entry remains available.
- Free setup validation checks local fields and authorized capability metadata only. It does not claim to verify network reachability, CORS or credentials.

## Live diagnostic flow

1. The user selects one model and protocol and confirms possible billing.
2. The app sends one non-streaming request with a fixed harmless prompt and a 32-token output cap only after explicit billing confirmation. Free setup validation and custom model discovery never send a generation request.
3. The app records only HTTP status, elapsed time and whether the protocol-level response shape is valid.
4. Errors are mapped to generated safe guidance. URLs, credentials, IP addresses, raw provider error messages and supplier-specific sentences are never added to results or reports.
5. Report export uses an explicit allowlist, not a blocklist.

The main platform may perform its documented routing and failover inside its own API. API Doctor itself never launches additional model requests or protocol batch runs.

## Trust boundaries

- The hosted API Doctor page has a restrictive script CSP. Official measurement builds allow only the Google tag script host in addition to self; no GTM container is used.
- GA4/Ads load only after explicit consent. DNT/GPC prevents loading regardless of the saved choice, revocation denies subsequent collection and clears known first-party measurement cookies, and ad personalization and Google signals remain disabled.
- Measurement URLs use an attribution-parameter allowlist. OAuth codes/state, credentials, prompts, outputs, model IDs, endpoint URLs and error details are never event fields.
- OAuth pages on the main site are a separate trust boundary; only the PKCE transaction is shared through browser session storage.
- Custom endpoint requests originate in the user's browser. Public endpoints require HTTPS; HTTP is allowed only for literal loopback development hosts. Public custom endpoints require a key; localhost checks may omit it.
- Custom endpoints must permit CORS. The app never routes custom keys through HeFu infrastructure.
- A model ID is public metadata. Prompt and response bodies are never added to application state or reports.

## Current limitations

- Text-only, one protocol per click; custom endpoints support Chat Completions, Responses and Anthropic Messages.
- No quality score, streaming test, multimodal test or production SLA claim.
- Browser storage is not used for long-lived login convenience by design.
- A valid response shape does not prove that every model parameter or business workload is supported.
