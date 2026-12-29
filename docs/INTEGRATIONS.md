# Client integrations

Minimal, runnable request shapes for the protocols API Doctor checks. Use them to confirm an endpoint before wiring a client, or as the starting point for your own integration.

## Endpoint facts (verified anonymously on 2026-12-20)

- OpenAI-compatible base URL: HK official recommendation is `https://api.hefu.hk/v1`, with `https://hefu.hk/v1` as an equivalent three-protocol alias (both serve the same routes; verified `GET /v1/models` without a key returns 401, i.e. route exists and requires auth). Anthropic clients set Base URL without trailing `/v1` (`https://api.hefu.hk` or `https://hefu.hk`, so SDK appends `/v1/messages`). Public catalog `api_mode` (singular) is native/display preference, not a client protocol limit; OAuth `api_modes` (plural) is the platform-allowed client protocol set. Official protocol reference: https://hefu.hk/docs#docs-protocols
- Direct API authentication: `Authorization: Bearer <HEFU_API_KEY>`. Create and scope keys in [HeFu Console](https://hefu.hk/dashboard).
- Cross-protocol conversion (verified on production 2026-12-25): chat models can be called via `/v1/chat/completions`, `/v1/responses` or `/v1/messages` regardless of upstream family — including function tools and SSE format conversion — with defaults such as optional `max_tokens` on `/v1/messages`, interchangeable `x-api-key`/`Bearer` auth and `max_completion_tokens` priority. Tool calls require the model to declare tool capability. Full matrix, minimal probes and boundaries: [Three-protocol conversion guide](https://hefu.hk/api-doctor/guides/three-protocol-conversion/) ([中文](https://hefu.hk/api-doctor/zh-cn/guides/three-protocol-conversion/)).
- OAuth user-pays alternative: API Doctor authorizes with `ext_api` + `ext_models:read` and calls `https://hefu.hk/api/v1/ext/{chat/completions,responses,messages}` with the user's token, so the tool never touches a raw API key.
- Exact model IDs come from `GET /v1/models` on your key, or from the model directory in the [HeFu API docs](https://hefu.hk/docs).

## Production-verified compatibility (2026-12-20)

The HeFu platform ran a real acceptance suite against production with temporary credentials that were disabled and deleted afterwards. Results: HK two rounds 15/15, CN (`glm-5.3`) 15/15.

Verified scenarios:

- Model discovery: `GET /v1/models` returns the real catalog.
- OpenAI Chat Completions: non-streaming, `max_completion_tokens` alias, SSE streaming, tool calling with tool-result round trip.
- OpenAI Responses: non-streaming with `instructions`, SSE streaming with `response.completed`, function_call with function_call_output round trip.
- Anthropic Messages: non-streaming, SSE streaming with `message_stop`, tool_use with tool_result round trip.
- OAuth public client: PKCE S256 authorization, one-time code exchange for access/refresh tokens.
- OAuth ext: `/ext/models`, Chat, Responses and Anthropic with a user token.

Protocol-level client coverage, per the platform's published compatibility list:

| Client / framework | Coverage |
|---|---|
| Codex | Responses non-streaming, streaming, tool loop |
| Claude Code | Anthropic Messages non-streaming, streaming, tool loop |
| Cline / Roo Code / OpenCode / OpenClaw | OpenAI Chat, model list, streaming, tool calling |
| ZCode / DeepSeek Harness | custom OpenAI/Anthropic provider; reuses Chat, Responses, Anthropic results |
| GitHub Copilot | OpenAI-compatible HTTP endpoint (official public preview); reuses Chat and tool calling |
| Cursor / Continue / Aider | OpenAI Chat with corresponding model capabilities |
| OpenHands / Goose | OpenAI Chat, streaming, tool calling |
| Cherry Studio / Chatbox / NextChat / LobeChat | OpenAI Chat GUI configuration and model list |
| Open WebUI / LibreChat / Dify | OpenAI-compatible connection, model list, Chat |
| Jan / Msty Studio / AnythingLLM | OpenAI-compatible connection and Chat; AnythingLLM base URL ends at `/v1` |
| TypingMind | full `/v1/chat/completions` endpoint URL; reuses Chat result |
| Obsidian Copilot / SillyTavern | custom OpenAI-compatible provider and Chat |
| LangChain (`ChatOpenAI`) / LlamaIndex (`OpenAI`) | official OpenAI-compatible wrappers for Chat |
| CrewAI / Microsoft AutoGen / n8n | OpenAI Chat and tool calling; workflow nodes reuse the model list |

Boundary: this is a protocol-level production test, not a per-client GUI click-through of every version and advanced feature. Vision, audio, video, tool and reasoning capabilities still depend on the live model catalog and each client's own capabilities.

## OpenAI Chat Completions

`max_completion_tokens` is accepted as the output-token cap alias (verified 2026-12-20).

```bash
export HEFU_API_KEY="your-api-key"

curl "https://hefu.hk/v1/chat/completions" \
  -H "Authorization: Bearer $HEFU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "your-model-id", "messages": [{"role": "user", "content": "Hello"}]}'
```

```python
import os
from openai import OpenAI

client = OpenAI(api_key=os.environ["HEFU_API_KEY"], base_url="https://hefu.hk/v1")
response = client.chat.completions.create(
    model="your-model-id",
    messages=[{"role": "user", "content": "Hello"}],
)
print(response)
```

```javascript
import OpenAI from "openai";

const client = new OpenAI({ apiKey: process.env.HEFU_API_KEY, baseURL: "https://hefu.hk/v1" });
const response = await client.chat.completions.create({
  model: "your-model-id",
  messages: [{ role: "user", content: "Hello" }],
});
console.log(response);
```

## OpenAI Responses (Codex-style providers)

The `instructions` field is accepted (verified 2026-12-20).

```bash
curl "https://hefu.hk/v1/responses" \
  -H "Authorization: Bearer $HEFU_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "your-model-id", "input": "Hello"}'
```

```python
import os
from openai import OpenAI

client = OpenAI(api_key=os.environ["HEFU_API_KEY"], base_url="https://hefu.hk/v1")
response = client.responses.create(model="your-model-id", input="Hello")
print(response)
```

## Anthropic Messages

```bash
curl "https://hefu.hk/v1/messages" \
  -H "Authorization: Bearer $HEFU_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{"model": "your-model-id", "max_tokens": 1024, "messages": [{"role": "user", "content": "Hello"}]}'
```

```python
import os
from anthropic import Anthropic

client = Anthropic(api_key=os.environ["HEFU_API_KEY"], base_url="https://hefu.hk")
response = client.messages.create(
    model="your-model-id",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello"}],
)
print(response.content)
```

```javascript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.HEFU_API_KEY, baseURL: "https://hefu.hk" });
const response = await client.messages.create({
  model: "your-model-id",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Hello" }],
});
console.log(response.content);
```

## Client field mapping

These clients accept a custom OpenAI-compatible provider. Point each field at the values above and validate with one minimal request (or with API Doctor) before real use.

| Client | Base URL field | Key field | Model field |
|---|---|---|---|
| Codex CLI | `base_url` (`~/.codex/config.toml`) | `env_key` | `model` |
| OpenCode | `provider.<key>.options.baseURL` (`opencode.json`) | `provider.<key>.options.apiKey`（如 `{env:HEFU_API_KEY}`） | 顶层 `model`（`"<provider>/<model-id>"`）+ `models` 键 |
| Claude Code | `ANTHROPIC_BASE_URL` | `ANTHROPIC_AUTH_TOKEN` | `ANTHROPIC_MODEL` |
| Cline | OpenAI-compatible → `openAiBaseUrl` | `openAiApiKey` | `openAiModelId` |
| Continue | provider `baseUrl` | `apiKey` | `model` |
| Roo Code | OpenAI-compatible provider base URL | API key | model ID |
| Cherry Studio | OpenAI-compatible provider URL | API key | model ID |
| Chatbox | Custom provider endpoint | API key | model ID |
| NextChat | `BASE_URL` (custom endpoint) | `API_KEY` | model ID |
| LobeChat | OpenAI-compatible provider endpoint | API key | model ID |
| Open WebUI | OpenAI API connection URL | API key | model ID |
| n8n | OpenAI credential `Base URL` | credential `API Key` | `Model: By ID` |

The mapping lists where each setting lives; it does not claim that every feature of every client has been tested against every model. Streaming, tool calling, structured output and multimodal behavior vary by model — verify them in the client itself.

## Team API keys, quotas and shared-wallet reconciliation (synthetic example)

For a runnable team scenario with 3 fictional members/projects on `example.com`, independent keys and spending limits sharing a main wallet, per-protocol document-call configuration, `X-Request-ID` ↔ `PlatformBilledRequest` reconciliation fields and 401/402/429 handling, see [`examples/long-doc-team-reconciliation/`](../examples/long-doc-team-reconciliation/) (`run_synthetic.py` runs offline against an in-process local Mock by default). It also documents the distinction between Console self-service (`/dashboard/subaccounts`, `/dashboard/usage`, `/dashboard/invoices`), review-gated Platform APIs (`/platform/*` management tokens) and OAuth `ext/usage/*` scopes. Reference facts: [HeFu team procurement section](https://hefu.hk/pricing?lang=en#team-procurement) and [API docs](https://hefu.hk/docs?lang=en).

## Before you integrate

1. Run API Doctor's free preflight against the endpoint to catch base-URL, protocol and model-ID mistakes. It sends no generation request.
2. Send one explicitly confirmed minimal live check to verify the response contract for the protocol you need.
3. Only then generate or paste the client configuration, and add advanced features (streaming, tools) one at a time.

## Boundaries

- Examples above are minimal non-streaming request shapes. They are not benchmarks and do not prove streaming, tool calling, structured output or multimodal support.
- Never expose your API key in client-side code that ships to end users. For SaaS products serving end users, use the OAuth/ext API, subaccounts and end-user keys described in the [HeFu API docs](https://hefu.hk/docs) instead of embedding a master key.
- Two different OAuth patterns apply depending on where your app runs: browser-only tools like API Doctor use a public client with PKCE S256 and keep tokens in memory; a server-side SaaS web app can use the authorization-code flow with a server-held client secret, shared-wallet ext billing and end-user `401`/`402` handling. For a production open-source example of the server-side pattern, see [DramaStudio](https://github.com/hefu-hk/dramastudio) (Apache-2.0) and its case study: [English](https://github.com/hefu-hk/dramastudio/blob/main/docs/hefu-app-integration-case.md) · [中文](https://github.com/hefu-hk/dramastudio/blob/main/docs/hefu-app-integration-case.zh-CN.md).
- Reports and guides from API Doctor deliberately exclude credentials, endpoint URLs, prompts and model outputs.
