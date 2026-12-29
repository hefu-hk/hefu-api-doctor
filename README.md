# HeFu API Doctor

[![CI](https://github.com/hefu-hk/hefu-api-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/hefu-hk/hefu-api-doctor/actions/workflows/ci.yml)

A local-first browser tool for AI API configuration, model discovery and controlled compatibility diagnostics.

Built for developers and teams who run more than one model or provider: agent and coding-tool users switching between Claude-, GPT-, DeepSeek- or Kimi-style models, and small AI SaaS or tool teams that prefer one base URL, one API key and one balance over separate accounts per provider. It pairs with the HeFu AI platform's unified multi-model API, unified billing, OAuth/ext API and end-user key management described in the [HeFu API docs](https://hefu.hk/docs). It is not aimed at casual chat users, at single-model users already served well by an official subscription, or at buyers choosing purely on token price.

- Live tool: https://hefu.hk/api-doctor/
- GitHub: https://github.com/hefu-hk/hefu-api-doctor
- Gitee mirror: https://gitee.com/hefu-oss/hefu-api-doctor
- 60-second mocked demo: [docs/demo.webm](docs/demo.webm)
- LLM-friendly product index: https://hefu.hk/api-doctor/llms.txt
- Markdown product overview: https://hefu.hk/api-doctor/index.md

## What it does

- Discovers public model IDs through HeFu OAuth or an explicit custom-endpoint `GET /models` request.
- Validates required fields and advertised model capabilities without sending a network or generation request.
- Runs one explicitly confirmed live request for OpenAI Chat Completions, OpenAI Responses or Anthropic Messages on HeFu.
- Supports Chat Completions, Responses and Anthropic Messages checks for custom OpenAI-compatible endpoints, including keyless localhost servers such as Ollama.
- Limits HeFu protocol choices to the capabilities advertised by the authorized model metadata.
- Generates configuration for Codex CLI, OpenCode, n8n, Claude Code, Cline, cURL, Python and Node.js.
- Provides no-request troubleshooting checklists for generic HTTP APIs, Claude Code, Codex CLI, OpenCode and n8n covering 401/404, rate-limit/balance, client-only and protocol/parameter incompatibility symptoms.
- Carries a verified model and protocol into the configuration generator without copying OAuth tokens or custom API keys.
- Exports a safe JSON report without credentials, endpoint URLs, prompts, model output or raw provider error messages.

The software is open source. Model API usage is not necessarily free: every live check requires explicit confirmation and may be billed by the selected provider. Model discovery and local setup validation do not send a generation request.

## Quick start

### Troubleshoot a client without a request

1. Open **Troubleshoot an error** and select HTTP API/cURL/SDK, Claude Code, Codex CLI, OpenCode or n8n.
2. Choose the symptom (404, 401/403, rate/balance, client-only or 400/incompatibility) to get a focused checklist. Failed checks also link directly to the matching checklist, guide and relevant console/catalog page. No endpoint, credential or network request is required for checklists.
3. Open the full bilingual guide or generate the matching client setup:

   - [Codex custom provider 404: Responses API checklist](https://hefu.hk/api-doctor/guides/codex-responses-404/) · [中文](https://hefu.hk/api-doctor/zh-cn/guides/codex-responses-404/)
   - [First successful call quick start (Claude Code, Codex, OpenCode)](https://hefu.hk/api-doctor/guides/first-success-quickstart/) · [中文](https://hefu.hk/api-doctor/zh-cn/guides/first-success-quickstart/)
   - [n8n OpenAI-compatible model node 404 checklist](https://hefu.hk/api-doctor/guides/n8n-openai-compatible-404/) · [中文](https://hefu.hk/api-doctor/zh-cn/guides/n8n-openai-compatible-404/)
   - [Three-protocol conversion guide: Chat, Responses and Anthropic Messages](https://hefu.hk/api-doctor/guides/three-protocol-conversion/) · [中文](https://hefu.hk/api-doctor/zh-cn/guides/three-protocol-conversion/)

The checklist provides guidance only; it does not claim to have tested the endpoint. Streaming, tool calling and structured output still require separate validation in the target client.

### Custom or local endpoint

1. Select **OpenAI-compatible** and enter the provider base URL, usually ending in `/v1`.
2. Enter an API key for a public provider. For a local Ollama server, use **Use local Ollama**; the key can remain empty.
3. Optionally select **Load model IDs**, or enter the exact model ID manually.
4. Select Chat Completions or Responses, then run **Run free preflight**.
5. Review the provider's price, explicitly consent and run one live check.
6. Select **Generate client setup** after a successful check.

Custom endpoints must permit browser CORS. Public endpoints require HTTPS; HTTP is accepted only for literal loopback hosts.

### HeFu OAuth

1. Select **Connect with HeFu** and authorize only `ext_api` and `ext_models:read`.
2. Choose a model returned for the current user and application. Unsupported protocols are not offered for that model.
3. Run the free setup check, review the estimated list price and explicitly consent to one live request.
4. Generate a client configuration or open HeFu Console. OAuth tokens are never inserted into generated code.

## Runnable synthetic example: long-document team & shared-wallet reconciliation

See [examples/long-doc-team-reconciliation/](examples/long-doc-team-reconciliation/) for an offline-runnable (local Mock by default, zero model spend) Python standard-library example covering three fictional members/projects with independent API keys and spending limits sharing one main wallet, one synthetic call each over OpenAI Chat, OpenAI Responses and Anthropic Messages, reconciliation via `X-Request-ID` and `PlatformBilledRequest` fields, a non-forged `null`-field commercial-invoice checklist, and 401/402/429 troubleshooting. All scenario identities and domains use `example.com` or clearly marked placeholders.

## Client integrations

Generated configurations cover Codex CLI, OpenCode, Claude Code, Cline, n8n, cURL, Python and Node.js. Any OpenAI-compatible client — Cherry Studio, Chatbox, NextChat, LobeChat, Open WebUI, Continue, Roo Code and similar tools — can be pointed at the same verified settings: provider base URL, one API key and the exact model ID. Anything beyond a minimal non-streaming text request — streaming, tool calling, structured output, multimodal — depends on the specific model and client and must be validated in your own integration. API Doctor exists to catch endpoint and model-ID mistakes before you burn quota in a client. Minimal runnable request shapes for each protocol live in [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md); platform capabilities for SaaS teams (OAuth/ext, subaccounts, end-user keys) live in the [HeFu API docs](https://hefu.hk/docs). For a complete open-source SaaS example combining OAuth login with shared-wallet ext billing on the server side, see the [DramaStudio integration case](https://github.com/hefu-hk/dramastudio/blob/main/docs/hefu-app-integration-case.md) ([中文](https://github.com/hefu-hk/dramastudio/blob/main/docs/hefu-app-integration-case.zh-CN.md)).

Production-tested scope (2026-12-20): the HeFu platform's acceptance suite passed 15/15 on HK (two rounds) and 15/15 on CN (`glm-5.3`) for model discovery, OpenAI Chat/Responses and Anthropic Messages streaming and tool-call loops, OAuth PKCE and the ext API. Protocol-level client coverage — Codex, Claude Code, Cline, Roo Code, OpenHands, Goose, LibreChat, LangChain, LlamaIndex, n8n and others — with explicit boundaries is listed in [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md). This is a protocol-level production test, not a claim that every client version, GUI flow or advanced feature is compatible.

## Why check the response contract?

HTTP 200 alone does not prove compatibility. API Doctor checks for a non-empty, protocol-appropriate response:

- Chat Completions: a choice containing a valid assistant message.
- Responses: a response object containing a message with an `output_text` part.
- Anthropic Messages: a message containing a valid text or tool-use content block.

A request can exhaust the fixed 32-token test budget before producing a visible message, especially with reasoning models. API Doctor reports this separately from an incompatible response and never sends an automatic follow-up request.

## Privacy and security

- No backend is required for the hosted static version.
- OAuth uses a public client and PKCE S256. Never configure a `client_secret` in this application.
- OAuth access and refresh tokens remain in page memory only. Leaving or reloading the page clears them.
- OAuth callback transactions expire after ten minutes; only that short-lived transaction uses `sessionStorage`.
- Custom API keys remain in React page memory and are not included in reports.
- Requests use `credentials: "omit"` and reject redirects.
- Reports use an explicit field allowlist and generated safe guidance rather than raw provider error text.
- There are no hidden batch runs or automatic model retries.
- Analytics and advertising scripts are absent by default. Official HK builds can enable Google Analytics and Google Ads only after explicit consent; DNT/GPC always blocks them and ad personalization stays off.

Leaving or reloading the page clears session credentials. Disconnecting clears the current page's OAuth data. Revoking the application's access entirely is done in HeFu Console → Authorized apps.

## Development

Requirements: Node.js 22 or later.

```bash
npm ci
cp .env.example .env.local
# Set the public OAuth client ID and exact callback for your deployment.
npm run dev
```

The Vite base path is `/api-doctor/`. The default hosted callback is derived from the current origin and base path. For an external self-hosted deployment, the API provider must permit browser CORS; do not weaken a provider's global CORS policy just for this tool.

```bash
npm test          # Unit tests, mocked network only
npm run build     # TypeScript and production build
npm run test:e2e # Local Chromium, all external requests mocked
npm audit        # Dependency vulnerability review
```

Set `CHROMIUM_PATH` if Chromium is not at `/usr/local/bin/chromium`.

To record the 60-second demonstration with mocked external requests:

```bash
npm run demo:record
```

## Hosted configuration

Only public browser values are supported:

```dotenv
VITE_HEFU_BASE_URL=https://hefu.hk
VITE_OAUTH_CLIENT_ID=oc_your_public_client_id
VITE_OAUTH_REDIRECT_URI=https://hefu.hk/api-doctor/
```

Optional measurement is empty by default. Official deployments can set `VITE_GA4_MEASUREMENT_ID`, `VITE_GOOGLE_ADS_ID`, a comma-separated `VITE_MEASUREMENT_LINKER_DOMAINS`, and `VITE_MEASUREMENT_COOKIE_DOMAIN`. All are public identifiers or hostnames, never secrets. Consent is the only value stored in `localStorage`; events are limited to OAuth start, diagnostic outcome and configuration copy with allowlisted technical fields. Page URLs retain only campaign/click attribution parameters, never OAuth codes or state.

The OAuth application must be a `public` client, allow `ext_api` and `ext_models:read`, and register the exact callback URL. Never place API keys or client secrets in Vite environment variables: all `VITE_*` values are public build output.

## Troubleshooting

- **401:** reconnect OAuth or replace the custom API key.
- **404:** check whether the base URL needs `/v1`, the protocol path and the exact model ID.
- **429:** inspect RPM, TPM, concurrency and daily limits separately.
- **CORS/network failure:** verify the URL, TLS, local server and browser CORS policy.
- **Output budget:** retest in your own integration with a larger output budget; the tool will not add another billable request automatically.

## Current scope

This release checks one protocol and one small non-streaming text request at a time. Custom endpoints support Chat Completions, Responses and Anthropic Messages (custom Anthropic requests send both `x-api-key` and `Authorization: Bearer` for gateway compatibility). The tool does not claim to prove multimodal support, tool calling, model quality, streaming behavior or production reliability. Multimodal suites, batch evaluation and team reports are future considerations, not current features.

## License

Apache-2.0. HeFu names and logos are not granted as general trademark rights by the code license.
