# Synthetic long-document team: API keys, quotas and shared-wallet reconciliation

A runnable, self-contained technical example for a fictional team that processes long documents with three independent API keys (one per member/project), configurable spending limits and a single shared main wallet — across **OpenAI Chat Completions, OpenAI Responses and Anthropic Messages**.

> **Synthetic data only.** Every person, project, email (`@example.com`), key string and amount in this example is fictional. Mock responses are produced by a local loopback server that sends `X-Synthetic-Mock: true` and are clearly labeled as synthetic. **Nothing here executes a real charge, proves an online production run or provides an invoice sample.** The commercial-invoice block is a `null`-field checklist to be filled from official records after review — it is not an invoice.

## Files

- `team.example.json` — 3 fictional members/projects, per-member model/protocol/budget/quota settings, snapshot prices verified from the public catalog, and the `null`-field invoice checklist.
- `run_synthetic.py` — Python 3.9+ **standard-library-only** runner: local mock server by default, protocol-specific request/response handling, free `GET /models` pre-check before inference, error classification for 401/403/402/429/404/400, and `merge_billed_rows()` to reconcile local calls with `PlatformBilledRequest` billing fields via `X-Request-ID`.
- `test_synthetic.py` — offline `unittest` suite (never calls external URLs or real models).

## Quick start (offline, zero cost)

```bash
# Run all 3 synthetic calls against an in-process local mock server and print summary:
python3 examples/long-doc-team-reconciliation/run_synthetic.py

# Also demonstrate merging local records with PlatformBilledRequest-shaped rows:
python3 examples/long-doc-team-reconciliation/run_synthetic.py --demo-merge

# Write full JSON report to a local file (no keys, prompts or full outputs stored):
python3 examples/long-doc-team-reconciliation/run_synthetic.py --out /tmp/team-reconciliation.json

# Run offline tests (same tests wired into this repository's GitHub Actions CI):
python3 -m unittest discover -s examples/long-doc-team-reconciliation -p "test_*.py" -v
```

`--live` mode exists for users who want to test their own account (`python3 run_synthetic.py --live --confirm-live-billing --base-url https://api.hefu.hk/v1` with real keys exported in `DOC_TEAM_ALICE_API_KEY`, `DOC_TEAM_BOB_API_KEY`, `DOC_TEAM_CAROL_API_KEY`). It refuses to run unless **both** `--live` and `--confirm-live-billing` are passed and all member env keys are present. It sends real, potentially billable model requests and **is not run in tests or CI**.

## Fact sources and verified parameters

All endpoint paths, field names and protocol shapes below were checked on **2026-12-29** against current public sources (not assumed):

| Fact item | Value used / verified | Public source |
|---|---|---|
| OpenAI Chat / Responses Base URL | `https://api.hefu.hk/v1` (HK recommended) or compatible alias `https://hefu.hk/v1` | `https://hefu.hk/openapi.yaml`, `https://hefu.hk/docs` |
| Anthropic Messages URL / SDK Base URL | Endpoint `POST https://api.hefu.hk/v1/messages`; Anthropic SDK Base URL is root `https://api.hefu.hk` (or `https://hefu.hk`) **without trailing `/v1`** | `https://hefu.hk/openapi.yaml`, `https://hefu.hk/docs` |
| Auth headers | OpenAI Chat/Responses: `Authorization: Bearer <key>`; Anthropic `/v1/messages`: `x-api-key: <key>` + `anthropic-version: 2023-06-01` (HeFu also accepts Bearer on `/v1/messages`) | OpenAPI `securitySchemes`, `/v1/messages` parameters |
| Member 1 model | `MiniMax-M2.5` — context window **200,000**, list prices **$0.313409** in / **$1.253737** out per 1M (same as `official_price`), `features: ["streaming", "function_call"]` | `https://hefu.hk/api/v1/public/models` (2026-12-29) |
| Member 2 model | `glm-5.3-flash` — context window **1,000,000**, **$0.119553** in / **$0.418435** out per 1M (official 1:1), `features` include **`reasoning`** | `https://hefu.hk/api/v1/public/models` (2026-12-29) |
| Member 3 model | `claude-haiku-4-5` — context window **200,000**, **$1.0** in / **$5.0** out per 1M, `features` include `function_call`, `reasoning` | `https://hefu.hk/api/v1/public/models` (2026-12-29) |
| Protocol response shapes | Chat: `choices[].message.content`, `usage.prompt_tokens`/`completion_tokens`; Responses: `object="response"`, `output[]` message `output_text`, `usage.input_tokens`/`output_tokens`; Messages: `type="message"`, `content[]` text blocks, `stop_reason` | OpenAPI schemas and `https://hefu.hk/docs#docs-protocols` |
| Budget parameter rules | Native Responses `max_output_tokens` must be ≥ **16** (Chat 1–15 explicit caps are raised during Chat→Responses conversion); `max_completion_tokens` takes priority over `max_tokens` on HeFu Chat; reasoning tokens share the output budget; omitted budgets use model defaults on HeFu | OpenAPI `ErrorResponse` & `ParameterGuidance` descriptions |
| Team & invoice facts | Subaccounts have independent keys & model permissions, share main wallet with spending limits, consolidated reconciliation by account & API key, commercial invoices issued after review from eligible orders | `https://hefu.hk/pricing?lang=en#team-procurement` |

> Prices and catalog composition change over time (and non-USD-origin rates can float slightly with FX). Snapshot prices in `team.example.json` are **used only for local mock estimates**; authoritative charges are platform settled amounts (`billed_amount`).

## Two ways to run reconciliation (Console self-service vs Platform API vs OAuth)

Important fact boundaries from official docs:

1. **Console self-service (main account managing its own team — no Platform API approval needed):**
   - Manage subaccounts, model permissions and spending limits: **`/dashboard/subaccounts`** (`https://hefu.hk/dashboard/subaccounts`)
   - Independent per-member/project API keys and per-key limits: **`/dashboard/keys`**
   - View usage, charges and call records by account and API key: **`/dashboard/usage`**
   - Shared main wallet balance and top-ups: **`/dashboard/billing`**
   - Commercial invoices: **`/dashboard/invoices`**
   - Anonymous deep links to `/dashboard/*` require signing in first; when sharing links for a new team sign-up flow, link to `/login?mode=register&redirect=%2Fdashboard%2Fsubaccounts` (URL-encoded `redirect=%2Fdashboard%2Fsubaccounts`).

2. **Platform account API (`/platform/*`, scope- and review-gated — not enabled for every team by default):**
   - Auth: OAuth2 `client_credentials` token from `POST https://hefu.hk/api/v1/oauth/token` using a **confidential management client** (`Bearer` management token). Official docs state platform management scopes require **separate review/approval and security policies** and policies can enforce IP allowlists and master switches. **Keep this management token on a restricted admin backend only — never hand it to team members or embed it in member scripts.**
   - Documented scopes (from OpenAPI endpoint `security` blocks and platform docs): `subaccounts:read` / `subaccounts:write`, `quotas:write`, `keys:read` / `keys:write`, `usage:read`, `billing:read` (`topups:create` for platform-created main-wallet top-ups — review-gated; do not build non-approved top-up automation).
   - Documented endpoints used conceptually in reconciliation:
     - `POST /platform/subaccounts` (body `PlatformSubaccountRequest`: `external_id` required, optional `display_name`, `spending_limits` `{USD: "20.000000"}`, `model_permissions`) — **note: omitted currencies safely default to enabled with `0` limit**, and new subaccounts default to safe zero-limit defaults.
     - `GET /platform/subaccounts/{id}` (accepts internal ID **or client `external_id`**), `PATCH` to update model permissions/status.
     - `PUT /platform/subaccounts/{id}/quota` (`PlatformQuotaRequest`: `currency`, `spending_limit` string or `enabled`; docs explicitly state **"Spending limits are not independent wallets or reserved funds"**).
     - `POST /platform/subaccounts/{id}/keys` (`PlatformKeyRequest` uses **`allowed_models`** on create; response `PlatformKey` exposes **`model_preferences.models`** and per-key `monthly_cost_limit_usd` / `daily_cost_limit_usd` fields — **plaintext key is returned only once on create and masked afterwards**). `DELETE /platform/subaccounts/{id}/keys/{keyId}` revokes a key.
     - `GET /platform/subaccounts/{id}/usage` (`from` inclusive UTC, `to` exclusive UTC, max range 366 days; settled subaccount usage and user cost by model and currency; `usage:read` scope).
     - `GET /platform/billing/requests/{request_id}` (`billing:read`; returns `PlatformBilledRequest` for exact request cost).
     - `GET /platform/billing/transactions` (`billing:read`; main-account wallet ledger) and `GET /platform/billing/balance`.

3. **OAuth `ext` read-only usage endpoints (`ext_usage:read`, `ext_balance:read` scopes — for application-integrated user-level reporting):**
   - `GET https://hefu.hk/api/v1/ext/usage/summary` (`start`/`end` RFC3339, max span **31 days**, `group_by=model`): `groups[]` contain `model`, `currency`, `amount` (string 6 decimals), `request_count`, `usage` (`input_tokens`, `cached_tokens`, `output_tokens`).
   - `GET https://hefu.hk/api/v1/ext/usage/records` (`limit` 1–100 default 50, `cursor` pagination): `data[]` contain `request_id`, `occurred_at`, `model` (or `tier` in tier display mode), `currency`, `amount`, `usage`; `has_more`/`next_cursor` for next page.
   - `GET https://hefu.hk/api/v1/ext/balance`: main-account wallet balance only — **subaccounts receive 403**.
   - Per official docs: scope must be enabled for the OAuth app and user consent refreshed; insufficient scope returns **403**; rate limiting returns **429 with `Retry-After`**; responses carry **`Cache-Control: no-store`** — do not cache them or share them with unrelated third parties. Each OAuth access token reflects its **authorizing user's** usage within that app, not a global all-members admin export.

## Main-account reconciliation field checklist (three layers)

Keep **business mapping**, **settled billing rows** and **wallet/invoice cash flow** separate so three numbers never get mixed: (a) token usage cost, (b) wallet cash top-ups, (c) invoiced order amounts.

### Layer A — Local per-request context captured by the team client (at call time)

| Field | Source | Why it matters |
|---|---|---|
| `request_id_header` (value of **`X-Request-ID` HTTP response header**) | Response headers | **Primary billing join key.** Official OpenAPI states it is the platform billing/correlation ID — *not* the completion/message `id` and *not* upstream request id. |
| `completion_id` (body `id`) | Response body | Keep for debugging only; do **not** use as billing join key (verified by unit test). |
| `external_id` / local `project_id` | Local team config | Local-to-platform mapping. Bill rows carry platform `request_id` and `model_id`, not your team's project nickname — so record the `request_id ↔ external_id` mapping locally at call time. |
| `key_label` (Key **id/name/masked** label only — **never plaintext key**) | Local key label or `PlatformKey` `id`/`name`/masked `key` | Groups cost by member/project key without exposing secrets. |
| Local UTC timestamp, `protocol`, requested `model` | Local | Matches time window filters and protocol breakdown. |

### Layer B — Settled platform billing fields (`PlatformBilledRequest` from `GET /platform/billing/requests/{request_id}` or `ext/usage/records`)

`merge_billed_rows()` in `run_synthetic.py` demonstrates this join and is unit-tested:

- **Identifiers & status**: `request_id`, `billing_status` (`settled`, `pending`, or non-settled reason string), `timestamp`, `currency` (`USD` or `CNY` — **never mix currencies without converting explicitly; sum per currency**).
- **Usage**: `input_tokens`, `output_tokens`, `cached_input_tokens`, `total_tokens` (or `ExtUsageRecords` `usage.input_tokens` / `cached_tokens` / `output_tokens`).
- **Money**: `billed_amount` (**final user charge, string; `null` while pending**), `standard_amount` (pre-discount snapshot amount), `discount_amount`, `discount_rate`, `applied_discounts[]` (`type`, `rate`, `amount`).
- **Settlement rule**: include in settled totals **only** rows where `billing_status == "settled"` and `billed_amount` is not `null`. Track `pending` / `missing_platform_row` separately and re-check after settlement before closing the billing period.

### Layer C — Rollups to reconcile against Console views

- **By member / subaccount (`external_id` ↔ subaccount `id` / `display_name`)**: `successful_calls` / `request_count`, `input_tokens`, `output_tokens`, `cached_tokens`, settled `billed_amount` sum by currency — cross-check with Console **`/dashboard/usage`** (by account & API key) or `GET /platform/subaccounts/{id}/usage`.
- **By API Key label**: same token and settled cost sums per key — cross-check per-key rows in Console `/dashboard/usage` and key `last_used_at` / limits in `PlatformKey`.
- **By model**: same sums per `model_id`/`model` — cross-check `ExtUsageSummary.groups[].model` or `group_by=model` summary.
- **Subaccount spending-limit ledger (`spending_limits` & `GET .../quota-transactions`)**: compare `used` consumption-limit progress (and `allocated`/`remaining` where returned) with your settled sums over the same period, remembering limits are caps not cash balances; only main-account wallet `transactions` and `balance` (`balance`/`bonus`/`available` or `PlatformBilledRequest` ledger) reflect actual wallet funds.

### Commercial invoices — `null`-field checklist (no invoice sample)

Per `https://hefu.hk/pricing?lang=en#team-procurement`, commercial invoices work like this: **add business name and tax ID → select eligible orders to request an invoice → download official PDF after review and issuance** (Console **`/dashboard/invoices`**). Invoices are tied to **eligible top-up orders**, not issued per token call. There is no invoice-generation API in public `openapi.yaml`.

Fill these fields manually from official console records and the **official PDF after issuance** (all `null` in `team.example.json` on purpose):

- `business_name` — company legal name submitted on the invoice request.
- `tax_id` — taxpayer / tax registration ID submitted.
- `eligible_topup_order_ids` — list of `order_id` values selected from eligible completed top-up orders (Console order list or `GET /platform/billing/topups` filtered by `status == "completed"` where applicable).
- `topup_order_amount_sum` & `currency` — sum of the **top-up order amounts** selected for invoicing (prepaid cash orders — **not** equal to period token consumption!).
- `application_status` — request/review/issued status as shown on `/dashboard/invoices`.
- `official_invoice_number` — invoice number printed on the official PDF **after issuance** (never invent a number before it exists).
- `official_pdf_sha256` — SHA-256 of the downloaded official PDF file for archival integrity.
- `official_pdf_downloaded_from` — official download record/URL reference from `/dashboard/invoices`.

**Rule:** top-up cash receipts (and the amount invoiced from those top-up orders) are prepaid funds — keep them separate from actual consumed model cost (`billed_amount` settled sums). Never reconcile invoice total to token spend without listing top-up timing and unused wallet balance.

## Common 401 / 402 / 429 troubleshooting (long-document team focus)

| HTTP | Error kind in script | Typical team cause | Fix & safe retry policy |
|---|---|---|---|
| **401** (`auth_error`) | Key missing, revoked, mistyped, or exported in a different shell than the process launching calls; wrong env var name | Check `os.environ` inside the actual running process. Confirm key status in Console `/dashboard/keys` (or `PlatformKey.is_active` / revoked keys). Note pre-auth 401s may have `error.code=null` and no `X-Request-ID`. **Never retry unchanged** — rotate/fix the key first. |
| **402** (`balance_or_quota_error`) | One of **three** layers is exhausted: (1) shared main wallet balance, (2) subaccount `spending_limit` (default **0** for new subaccounts when not set!), (3) per-Key `monthly_cost_limit_usd` / `daily_cost_limit_usd` | Check all 3 separately: main wallet on `/dashboard/billing` (use currently available payment methods — channels like Stripe can be paused), subaccount limits on `/dashboard/subaccounts`, and per-key limits in `/dashboard/keys`. Raising a subaccount limit does **not** top up the main wallet; topping up the wallet does **not** raise a zero subaccount spending limit. **Do not auto-retry** until cause resolved. |
| **429** (`rate_limit`) | RPM / TPM / concurrency quota, or `ext` API rate limit (429 includes `Retry-After` per official docs) | Surface `Retry-After` header and HTTP 429 in logs. Do **not** retry immediately or spawn parallel retries inside a document pipeline. Wait the indicated interval (or exponential backoff with jitter if header absent), then retry **once explicitly**. Split large batches into smaller concurrency and check quota types separately (RPM ≠ TPM ≠ concurrent streams). |
| Bonus: **400 / timeout** | Long-document pipelines often hit parameter or disconnect traps | 400: read `error.param` / `error.code` (`invalid_request_parameter`, `capability_not_supported` for tools on text-only models, native Responses budget `<16`, reasoning budget `output_token_limit_exceeded` after guard retry). **Timeout/disconnect**: official docs warn upstream work that already started can finish and bill actual usage — **do not blindly retry on timeout** before checking call records / `X-Request-ID` settlement. |

## 中文要点速览（与英文同口径）

- **默认零成本可跑**：直接执行 `python3 examples/long-doc-team-reconciliation/run_synthetic.py` 即可在本地内存 Mock 服务上跑通三个虚构成员/项目的三种协议调用与按 Key/模型/项目汇总对账，不访问外网、不产生任何扣费。真实接口运行需显式 `--live --confirm-live-billing` 并提供环境变量里的 Key（本仓库测试和 CI 绝不跑 live）。
- **虚构数据纪律**：人名、项目、邮箱只用 `@example.com` 与虚构字符串，Mock Key 明确标注非真实格式；报告只记录 `X-Request-ID` 关联和本地映射，不记录明文 Key、完整提示词或完整输出。商业发票只提供全部为 `null` 的字段核对清单（回填自审核开具后的官方 PDF 与 `/dashboard/invoices` 记录），不生成或伪造任何发票样本。
- **三条对账铁律**：① 按响应头 `X-Request-ID`（而非 completion `id`）关联 `PlatformBilledRequest`，且只把 `billing_status="settled"` 且 `billed_amount` 非空的行计入已结算金额；② 子账号 `spending_limit` 是消费上限不是独立钱包，新建子账号不填限额默认 **0**（402 排查要分清主钱包余额、子账号限额、单 Key 日月限额三层）；③ 商业发票对应“符合条件充值订单”的预付现金口径，与实际 token 消耗分开统计。
