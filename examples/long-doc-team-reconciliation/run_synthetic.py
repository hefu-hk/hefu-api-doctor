#!/usr/bin/env python3
"""Synthetic long-document team example with shared-wallet reconciliation.

Default mode is an offline local Mock server: zero external requests, zero cost.
Live mode requires explicit --live --confirm-live-billing flags and real env keys,
and never runs automatically in tests or CI.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
DEFAULT_CONFIG = HERE / "team.example.json"
MONEY_PLACES = Decimal("0.000001")


def money(value: Decimal | str | int | float) -> Decimal:
    return Decimal(str(value)).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)


def money_str(value: Decimal | str | int | float) -> str:
    return f"{money(value):.6f}"


def strip_endpoint_tail(base_url: str) -> str:
    out = base_url.strip().rstrip("/")
    for suffix in ("/chat/completions", "/responses", "/messages"):
        if out.lower().endswith(suffix):
            out = out[: -len(suffix)].rstrip("/")
            break
    return out


def build_endpoint(base_url: str, protocol: str) -> str:
    base = strip_endpoint_tail(base_url)
    if protocol == "chat":
        return (base if base.endswith("/v1") else base + "/v1") + "/chat/completions"
    if protocol == "responses":
        return (base if base.endswith("/v1") else base + "/v1") + "/responses"
    if protocol == "anthropic":
        return (base if base.endswith("/v1") else base + "/v1") + "/messages"
    raise ValueError(f"Unsupported protocol: {protocol}")


def models_endpoint(base_url: str) -> str:
    base = strip_endpoint_tail(base_url)
    return (base if base.endswith("/v1") else base + "/v1") + "/models"


def build_headers(protocol: str, api_key: str) -> dict[str, str]:
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "hefu-synthetic-team-example/1.0",
    }
    if protocol == "anthropic":
        headers["x-api-key"] = api_key
        headers["anthropic-version"] = "2023-06-01"
    else:
        headers["Authorization"] = f"Bearer {api_key}"
    return headers


def build_body(protocol: str, model: str, prompt_text: str, budget: int) -> dict[str, Any]:
    if protocol == "chat":
        return {"model": model, "messages": [{"role": "user", "content": prompt_text}], "max_tokens": budget}
    if protocol == "responses":
        return {"model": model, "input": prompt_text, "max_output_tokens": budget}
    if protocol == "anthropic":
        return {"model": model, "max_tokens": budget, "messages": [{"role": "user", "content": prompt_text}]}
    raise ValueError(f"Unsupported protocol: {protocol}")


def make_synthetic_document(cfg: dict[str, Any]) -> str:
    count = int(cfg["document"]["paragraphs_per_call"])
    lines = [cfg["document"]["prompt_instruction"]]
    for i in range(1, count + 1):
        lines.append(
            f"Clause {i}: Synthetic retention review rule {i} applies to fictional file EX-{1000 + i} "
            f"under example.com policy. Owner must verify retention class R{(i % 5) + 1} before archive."
        )
    return "\n".join(lines)


def classify_error(status: int, body: Any, retry_after: str | None, protocol: str) -> dict[str, Any]:
    err = body.get("error") if isinstance(body, dict) and isinstance(body.get("error"), dict) else {}
    code = err.get("code") if isinstance(err, dict) else None
    param = err.get("param") if isinstance(err, dict) else None
    err_type = err.get("type") if isinstance(err, dict) else None
    msg = err.get("message") if isinstance(err, dict) and isinstance(err.get("message"), str) else ""
    base = {"ok": False, "http_status": status, "error_code": code, "error_param": param, "error_type": err_type}
    if status == 401:
        base.update({
            "error_kind": "auth_error",
            "retry_recommended": False,
            "hint": "Check key exists, is active and is loaded in THIS process env (pre-auth 401 may have error.code=null and no X-Request-ID).",
        })
    elif status == 403:
        base.update({
            "error_kind": "permission_error",
            "retry_recommended": False,
            "hint": "Authenticated but forbidden: check subaccount model_permissions / key allowed_models / OAuth scope. Changing base URL grants no permission.",
        })
    elif status == 402:
        base.update({
            "error_kind": "balance_or_quota_error",
            "retry_recommended": False,
            "hint": (
                "Distinguish 3 layers: (1) shared main wallet balance insufficient (check console /dashboard/billing for live payment options); "
                "(2) subaccount spending_limit exhausted (limits are caps, not separate wallets — main account raises limit); "
                "(3) per-API-key daily/monthly cost limit reached (edit key limits). Do not retry before resolving."
            ),
        })
    elif status == 429:
        base.update({
            "error_kind": "rate_limit",
            "retry_after": retry_after,
            "retry_recommended": False,
            "hint": "Do not auto-retry in a tight loop. Honor Retry-After, separate RPM/TPM/concurrency limits, then retry once explicitly.",
        })
    elif status == 404:
        base.update({
            "error_kind": "not_found_error",
            "retry_recommended": False,
            "hint": "Check exact model ID via free GET /models and clean Base URL ending in /v1 (or root without /v1 for Anthropic SDK).",
        })
    elif status in (400, 422):
        base.update({
            "error_kind": "parameter_or_capability_error",
            "retry_recommended": False,
            "hint": f"Inspect error.param/error.code (code={code}, param={param}). Tools need declared function_call capability; native Responses output budget >=16; reasoning budgets share space with visible output.",
        })
    else:
        base.update({
            "error_kind": "server_or_network_error",
            "retry_recommended": False,
            "hint": "Do NOT blind-retry after timeout/5xx before checking call records: upstream work started before disconnect can still be billed on actual usage. Reconcile by X-Request-ID / console usage first.",
        })
    return base


def parse_success(protocol: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
    req_id = headers.get("x-request-id")
    is_mock = headers.get("x-synthetic-mock", "").lower() == "true"
    out_text = ""
    usage: dict[str, Any] = {}
    finish = None
    completion_id = payload.get("id")
    if protocol == "chat":
        choices = payload.get("choices") or []
        first = choices[0] if choices and isinstance(choices[0], dict) else {}
        msg = first.get("message") if isinstance(first, dict) else {}
        out_text = (msg or {}).get("content") or ""
        finish = first.get("finish_reason")
        raw_u = payload.get("usage") or {}
        usage = {"input_tokens": int(raw_u.get("prompt_tokens") or 0), "output_tokens": int(raw_u.get("completion_tokens") or 0)}
    elif protocol == "responses":
        for item in payload.get("output") or []:
            if isinstance(item, dict):
                for part in item.get("content") or []:
                    if isinstance(part, dict) and part.get("type") == "output_text" and part.get("text"):
                        out_text += part["text"]
        finish = payload.get("status")
        raw_u = payload.get("usage") or {}
        usage = {"input_tokens": int(raw_u.get("input_tokens") or 0), "output_tokens": int(raw_u.get("output_tokens") or 0)}
    elif protocol == "anthropic":
        for block in payload.get("content") or []:
            if isinstance(block, dict) and block.get("type") == "text" and block.get("text"):
                out_text += block["text"]
        finish = payload.get("stop_reason")
        raw_u = payload.get("usage") or {}
        usage = {"input_tokens": int(raw_u.get("input_tokens") or 0), "output_tokens": int(raw_u.get("output_tokens") or 0)}
    cached = 0
    raw_u = payload.get("usage") or {}
    if isinstance(raw_u.get("prompt_tokens_details"), dict):
        cached = int(raw_u["prompt_tokens_details"].get("cached_tokens") or 0)
    usage["cached_tokens"] = cached
    return {
        "ok": True,
        "http_status": 200,
        "request_id_header": req_id,
        "completion_id": completion_id,
        "source": "local_synthetic_mock" if is_mock else "external_http",
        "output_preview_label": "[synthetic mock output — not a real model response]" if is_mock else "[text omitted from reconciliation report]",
        "finish_or_status": finish,
        "output_nonempty": bool(out_text.strip()),
        **usage,
    }


def do_post_json(url: str, headers: dict[str, str], body: dict[str, Any], timeout: float) -> tuple[int, Any, dict[str, str]]:
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                data = {}
            return resp.status, data, {k.lower(): v for k, v in resp.headers.items()}
    except urllib.error.HTTPError as e:
        try:
            raw = e.read()
            headers = {k.lower(): v for k, v in e.headers.items()}
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                data = {"_non_json_bytes": len(raw)}
            return e.code, data, headers
        finally:
            e.close()


def get_json(url: str, headers: dict[str, str], timeout: float) -> tuple[int, Any]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            raw = e.read()
            headers_status = e.code
        finally:
            e.close()
        try:
            return headers_status, json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return headers_status, {}
    except (urllib.error.URLError, TimeoutError):
        return 0, {}


def run_team_calls(cfg: dict[str, Any], base_url: str | None = None, live: bool = False, confirm_live: bool = False, check_model_list: bool = True, timeout_override: float | None = None, injected_context: dict[str, Any] | None = None) -> dict[str, Any]:
    if live and not confirm_live:
        raise SystemExit("Refusing live calls without --confirm-live-billing. Live calls spend real shared-wallet funds.")
    members = cfg["members"]
    currency = cfg["team"]["currency"]
    timeout_s = float(timeout_override or cfg.get("default_timeout_seconds", 120))
    prompt_text = make_synthetic_document(cfg)
    prompt_hash = hashlib.sha256(prompt_text.encode("utf-8")).hexdigest()[:16]

    # Optional free model-list verification before any generation (one GET per distinct model root)
    skipped_models: list[dict[str, Any]] = []
    if check_model_list:
        checked_cache: dict[str, set[str] | None] = {}
        for m in members:
            eff_base = resolve_base_url(cfg, m, live, base_url)
            m_ep = models_endpoint(eff_base)
            if m_ep not in checked_cache:
                key_val = resolve_key(cfg, m, live)
                h = {"Authorization": f"Bearer {key_val}", "Accept": "application/json"}
                st, payload = get_json(m_ep, h, min(timeout_s, 30.0))
                ids = None
                if st == 200 and isinstance(payload, dict) and isinstance(payload.get("data"), list):
                    ids = {x["id"] for x in payload["data"] if isinstance(x, dict) and isinstance(x.get("id"), str)}
                checked_cache[m_ep] = ids
            known = checked_cache[m_ep]
            if known is not None and m["model"] not in known:
                skipped_models.append({"external_id": m["external_id"], "model": m["model"], "reason": "model ID not returned by GET /models for this endpoint/key — blocked BEFORE generation"})

    skipped_ids = {s["external_id"] for s in skipped_models}
    records: list[dict[str, Any]] = []
    failures: list[dict[str, Any]] = []
    seq = 0
    for m in members:
        if m["external_id"] in skipped_ids:
            continue
        seq += 1
        key_val = resolve_key(cfg, m, live)
        eff_base = resolve_base_url(cfg, m, live, base_url)
        url = build_endpoint(eff_base, m["protocol"])
        body = build_body(m["protocol"], m["model"], prompt_text, int(m["output_budget"]))
        headers = build_headers(m["protocol"], key_val)
        t0 = time.monotonic()
        status, payload, resp_headers = do_post_json(url, headers, body, timeout_s)
        latency_ms = int((time.monotonic() - t0) * 1000)
        # Never emit or log raw API keys in any result path
        common = {
            "external_id": m["external_id"],
            "member_label": m["member_label"],
            "email_fictional_or_config": m["email"],
            "project_id": m["project_id"],
            "protocol": m["protocol"],
            "model": m["model"],
            "api_key_env_name": m["api_key_env"],
            "key_label": f"key-ref:{m['api_key_env']}",
            "prompt_sha256_16": prompt_hash,
            "prompt_char_count": len(prompt_text),
            "latency_ms": latency_ms,
        }
        if status == 200 and isinstance(payload, dict):
            parsed = parse_success(m["protocol"], payload, resp_headers)
            price = m["price_snapshot_usd_per_1m"]
            est_cost = money(Decimal(parsed["input_tokens"]) * Decimal(str(price["input"])) / Decimal(1_000_000) + Decimal(parsed["output_tokens"]) * Decimal(str(price["output"])) / Decimal(1_000_000))
            rec = {
                **common,
                **parsed,
                "estimated_cost_snapshot_price": money_str(est_cost),
                "currency": currency,
                "price_basis": "config_snapshot_2026-12-29_for_mock_estimate_only_check_live_billed_amount",
            }
            if not parsed["request_id_header"] and not live:
                failures.append({**common, "http_status": status, "error_kind": "missing_request_id_header_in_mock", "retry_recommended": False})
            records.append(rec)
        else:
            err = classify_error(status, payload, resp_headers.get("retry-after"), m["protocol"])
            failures.append({**common, **err})

    report = build_reconciliation(members, records, failures, currency)
    report["per_request_records"] = [
        {
            "external_id": r["external_id"],
            "project_id": r["project_id"],
            "key_label": r["key_label"],
            "protocol": r["protocol"],
            "model": r["model"],
            "request_id_header": r["request_id_header"],
            "completion_id": r["completion_id"],
            "source": r["source"],
            "input_tokens": r["input_tokens"],
            "cached_tokens": r.get("cached_tokens", 0),
            "output_tokens": r["output_tokens"],
            "estimated_cost_snapshot_price": r["estimated_cost_snapshot_price"],
            "currency": r["currency"],
            "latency_ms": r["latency_ms"],
        }
        for r in records
    ]
    report["meta"] = {
        "live_mode": live,
        "synthetic_config": cfg["meta"]["synthetic"],
        "any_external_http": any(r.get("source") == "external_http" for r in records),
        "pre_call_skipped_invalid_models": skipped_models,
        "note": "No prompts, full model outputs or raw API keys are stored in this report.",
    }
    return report


def resolve_base_url(cfg: dict[str, Any], m: dict[str, Any], live: bool, override: str | None) -> str:
    if override:
        return override
    if m["protocol"] == "anthropic":
        return cfg["team"]["anthropic_base_url_root"]
    return cfg["team"]["openai_base_url"]


def resolve_key(cfg: dict[str, Any], m: dict[str, Any], live: bool) -> str:
    if live:
        import os
        val = os.environ.get(m["api_key_env"], "").strip()
        if not val:
            raise SystemExit(f"Missing required environment variable {m['api_key_env']} for live mode.")
        return val
    return m["mock_key"]


def build_reconciliation(members: list[dict[str, Any]], records: list[dict[str, Any]], failures: list[dict[str, Any]], currency: str) -> dict[str, Any]:
    by_member: dict[str, dict[str, Any]] = {}
    by_key: dict[str, dict[str, Any]] = {}
    by_model: dict[str, dict[str, Any]] = {}
    for m in members:
        by_member[m["external_id"]] = {
            "member_label": m["member_label"],
            "contact": m["email"],
            "project_id": m["project_id"],
            "protocol": m["protocol"],
            "spending_limit_usd": m["spending_limit_usd"],
            "successful_calls": 0,
            "input_tokens": 0,
            "cached_tokens": 0,
            "output_tokens": 0,
            "run_estimated_cost_usd": Decimal("0"),
        }
    for r in records:
        b = by_member[r["external_id"]]
        b["successful_calls"] += 1
        b["input_tokens"] += r["input_tokens"]
        b["cached_tokens"] += r.get("cached_tokens", 0)
        b["output_tokens"] += r["output_tokens"]
        b["run_estimated_cost_usd"] += Decimal(r["estimated_cost_snapshot_price"])
        for group, k in ((by_key, f"{r['external_id']} | {r['key_label']}"), (by_model, r["model"])):
            entry = group.setdefault(k, {"successful_calls": 0, "input_tokens": 0, "output_tokens": 0, "cost_sum_usd": Decimal("0")})
            entry["successful_calls"] += 1
            entry["input_tokens"] += r["input_tokens"]
            entry["output_tokens"] += r["output_tokens"]
            entry["cost_sum_usd"] += Decimal(r["estimated_cost_snapshot_price"])

    fail_by_kind: dict[str, int] = defaultdict(int)
    fail_by_status: dict[str, int] = defaultdict(int)
    for f in failures:
        fail_by_kind[f.get("error_kind", "unknown")] += 1
        fail_by_status[str(f.get("http_status", "none"))] += 1

    total_cost = sum((b["run_estimated_cost_usd"] for b in by_member.values()), Decimal("0"))

    def fmt_member(d: dict[str, Any]) -> dict[str, Any]:
        out = dict(d)
        out["run_estimated_cost_usd"] = money_str(out["run_estimated_cost_usd"])
        return out

    def fmt_group(d: dict[str, Any]) -> dict[str, Any]:
        out = dict(d)
        out["cost_sum_usd"] = money_str(out.pop("cost_sum_usd"))
        return out

    return {
        "currency": currency,
        "main_wallet_shared_summary": {
            "successful_calls": len(records),
            "failed_calls": len(failures),
            "run_estimated_cost_usd_total": money_str(total_cost),
            "note": "Run estimate uses config snapshot price for illustration. Settled billing authority is PlatformBilledRequest.billed_amount on billing_status=settled (merge_billed_rows()).",
        },
        "by_member_or_project": {k: fmt_member(v) for k, v in by_member.items()},
        "by_api_key_label": {k: fmt_group(v) for k, v in by_key.items()},
        "by_model": {k: fmt_group(v) for k, v in by_model.items()},
        "failure_breakdown": {
            "by_error_kind": dict(sorted(fail_by_kind.items())),
            "by_http_status": dict(sorted(fail_by_status.items())),
            "details": failures,
        },
    }


def merge_billed_rows(local_records: list[dict[str, Any]], platform_rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Join local per-member records to PlatformBilledRequest rows on X-Request-ID (not completion id).

    Only billing_status == 'settled' with non-null billed_amount enters settled totals.
    Pending/unsettled rows stay out of settled cost totals so cash flow and accrued usage are never conflated.
    """
    platform_by_id = {p["request_id"]: p for p in platform_rows}
    merged = []
    matched_settled_cost: dict[str, Decimal] = defaultdict(lambda: Decimal("0"))
    pending_or_unsettled = []
    unmatched_local = []
    for r in local_records:
        rid = r.get("request_id_header")
        p = platform_by_id.get(rid) if rid else None
        row = {
            "external_id": r["external_id"],
            "key_label": r["key_label"],
            "model_local": r["model"],
            "request_id_header": rid,
            "completion_id_not_used_for_billing": r.get("completion_id"),
            "matched_platform_row": p is not None,
            "billing_status": p.get("billing_status") if p else "missing_platform_row",
            "billed_amount": p.get("billed_amount") if p else None,
            "currency": p.get("currency") if p else None,
            "input_tokens_billed": p.get("input_tokens") if p else None,
            "output_tokens_billed": p.get("output_tokens") if p else None,
            "cached_input_tokens": p.get("cached_input_tokens") if p else None,
            "standard_amount": p.get("standard_amount") if p else None,
            "discount_amount": p.get("discount_amount") if p else None,
            "discount_rate": p.get("discount_rate") if p else None,
            "timestamp": p.get("timestamp") if p else None,
        }
        if p and p.get("billing_status") == "settled" and p.get("billed_amount") is not None:
            matched_settled_cost[r["external_id"]] += money(str(p["billed_amount"]))
        elif not p:
            pending_or_unsettled.append({"request_id": rid, "external_id": r["external_id"], "billing_status": row["billing_status"]})
        merged.append(row)
    local_rids = {r.get("request_id_header") for r in local_records}
    external_ids = {r.get("request_id_header"): r["external_id"] for r in local_records}
    for p in platform_rows:
        if p.get("billing_status") != "settled" or p.get("billed_amount") is None:
            pending_or_unsettled.append({
                "request_id": p.get("request_id"),
                "external_id": external_ids.get(p.get("request_id")),
                "billing_status": p.get("billing_status"),
            })
    return {
        "local_requests": len(local_records),
        "platform_rows": len(platform_rows),
        "merged": merged,
        "settled_amount_by_member": {k: money_str(v) for k, v in sorted(matched_settled_cost.items())},
        "pending_or_unsettled_count": len(pending_or_unsettled),
        "pending_or_unsettled": pending_or_unsettled,
        "platform_only_row_count": sum(1 for p in platform_rows if p.get("request_id") not in local_rids),
    }


class LocalMockState:
    """In-process mock state for offline testing. Never binds external addresses."""

    def __init__(self, cfg: dict[str, Any]):
        self.lock = threading.Lock()
        self.key_to_member: dict[str, dict[str, Any]] = {m["mock_key"]: m for m in cfg["members"]}
        self.catalog_models: list[str] = sorted({m["model"] for m in cfg["members"]})
        self.used_by_member: dict[str, Decimal] = {m["external_id"]: Decimal("0") for m in cfg["members"]}
        self.wallet_balance_usd = Decimal("100.000000")
        self.request_seq = 0
        self.injected: dict[str, list[tuple[int, dict[str, Any], dict[str, str]]]] = defaultdict(list)
        self.all_injected: list[tuple[int, dict[str, Any], dict[str, str]]] = []
        self.inference_calls_received = 0

    def inject_next_for_key(self, key_or_all: str, status: int, payload: dict[str, Any], extra_headers: dict[str, str] | None = None) -> None:
        with self.lock:
            item = (status, payload, extra_headers or {})
            if key_or_all == "*":
                self.all_injected.append(item)
            else:
                self.injected[key_or_all].append(item)


class LocalMockHandler(BaseHTTPRequestHandler):
    server_version = "SyntheticTeamMock/1.0"

    def log_message(self, fmt: str, *args: Any) -> None:
        return  # keep CI stdout clean; never log headers or keys

    @property
    def state(self) -> LocalMockState:
        return self.server.state  # type: ignore[attr-defined]

    def _send(self, status: int, payload: Any, headers: dict[str, str] | None = None, req_id: str | None = None) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Synthetic-Mock", "true")
        if req_id:
            self.send_header("X-Request-ID", req_id)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] == "/v1/models":
            key = self.headers.get("Authorization", "").replace("Bearer ", "", 1).strip()
            if key not in self.state.key_to_member:
                self._send(401, {"error": {"message": "Missing or invalid authentication", "type": "authentication_error", "code": None, "param": None}})
                return
            ids = self.state.catalog_models
            self._send(200, {"object": "list", "data": [{"id": i, "object": "model"} for i in ids]})
            return
        self._send(404, {"error": {"message": "not found", "type": "invalid_request_error"}})

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        length = int(self.headers.get("Content-Length", "0"))
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            self._send(400, {"error": {"message": "invalid json", "type": "invalid_request_error", "code": "invalid_request_parameter"}})
            return
        with self.state.lock:
            self.state.inference_calls_received += 1
            key = (self.headers.get("Authorization", "").replace("Bearer ", "", 1).strip() if self.headers.get("Authorization") else (self.headers.get("x-api-key") or "").strip())
            member = self.state.key_to_member.get(key)
            if member is None:
                # Pre-auth rejection: no X-Request-ID header and code=null, matching observed gateway behavior
                self._send(401, {"error": {"message": "Missing or invalid authentication", "type": "authentication_error", "code": None, "param": None}})
                return
            if self.state.all_injected:
                st, payload, hdrs = self.state.all_injected.pop(0)
                self._send(st, payload, hdrs, None if st == 401 else "req-mock-err")
                return
            if self.state.injected.get(key):
                st, payload, hdrs = self.state.injected[key].pop(0)
                self._send(st, payload, hdrs, None if st == 401 else "req-mock-err")
                return

            self.state.request_seq += 1
            seq = self.state.request_seq
            req_id = f"req-mock-synthetic-{seq:04d}"
            m_ids = member["model"]
            model_in_req = body.get("model")
            if model_in_req != m_ids:
                self._send(404, {"error": {"message": "Model not found or not in subaccount permissions", "type": "invalid_request_error", "code": "model_not_found", "param": "model"}}, req_id=req_id)
                return

            budget = body.get("max_tokens") or body.get("max_output_tokens") or 512
            prompt_raw = body.get("input") if isinstance(body.get("input"), str) else ""
            if not prompt_raw and body.get("messages"):
                prompt_raw = " ".join(str(x.get("content", "")) for x in body["messages"] if isinstance(x, dict))
            input_tokens = max(16, len(prompt_raw) // 4)
            output_tokens = min(160, max(32, int(budget) // 20))
            price = member["price_snapshot_usd_per_1m"]
            cost = money(Decimal(input_tokens) * Decimal(str(price["input"])) / Decimal(1_000_000) + Decimal(output_tokens) * Decimal(str(price["output"])) / Decimal(1_000_000))

            limit = money(member["spending_limit_usd"])
            key_limit = money(member["key_monthly_cost_limit_usd"])
            used = self.state.used_by_member[member["external_id"]]
            if self.state.wallet_balance_usd < cost or used + cost > limit or cost > key_limit:
                self._send(402, {"error": {"message": "Insufficient balance or spending limit reached", "type": "insufficient_quota", "code": None, "param": None}}, req_id=req_id)
                return

            self.state.used_by_member[member["external_id"]] = used + cost
            self.state.wallet_balance_usd = money(self.state.wallet_balance_usd - cost)
            mock_text = f"[SYNTHETIC MOCK OUTPUT {req_id}] summary placeholder for {member['project_id']}"

            proto = "chat"
            if path.endswith("/responses"):
                proto = "responses"
                payload = {
                    "id": f"resp-mock-{seq:04d}",
                    "object": "response",
                    "created_at": int(time.time()),
                    "status": "completed",
                    "model": model_in_req,
                    "output": [{"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": mock_text}]}],
                    "usage": {"input_tokens": input_tokens, "output_tokens": output_tokens, "total_tokens": input_tokens + output_tokens},
                }
            elif path.endswith("/messages"):
                proto = "anthropic"
                payload = {
                    "id": f"msg-mock-{seq:04d}",
                    "type": "message",
                    "role": "assistant",
                    "model": model_in_req,
                    "content": [{"type": "text", "text": mock_text}],
                    "stop_reason": "end_turn",
                    "usage": {"input_tokens": input_tokens, "output_tokens": output_tokens},
                }
            else:
                payload = {
                    "id": f"chatcmpl-mock-{seq:04d}",
                    "object": "chat.completion",
                    "created": int(time.time()),
                    "model": model_in_req,
                    "choices": [{"index": 0, "message": {"role": "assistant", "content": mock_text}, "finish_reason": "stop"}],
                    "usage": {"prompt_tokens": input_tokens, "completion_tokens": output_tokens, "total_tokens": input_tokens + output_tokens},
                }
            _ = proto
            self._send(200, payload, req_id=req_id)


def start_local_mock(cfg: dict[str, Any]) -> tuple[ThreadingHTTPServer, LocalMockState, str]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), LocalMockHandler)
    state = LocalMockState(cfg)
    server.state = state  # type: ignore[attr-defined]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{server.server_address[1]}/v1"
    return server, state, base_url


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Synthetic long-document team + shared-wallet reconciliation example")
    parser.add_argument("--config", default=str(DEFAULT_CONFIG), help="Path to synthetic team JSON config")
    parser.add_argument("--out", default="", help="Optional path to write full JSON reconciliation report")
    parser.add_argument("--no-model-list-check", action="store_true", help="Skip free GET /models pre-check (for endpoints without /models)")
    parser.add_argument("--live", action="store_true", help="Opt into real HTTP calls (never default, not run in CI)")
    parser.add_argument("--confirm-live-billing", action="store_true", help="Required together with --live to acknowledge real billing")
    parser.add_argument("--base-url", default=None, help="Override base URL in mock or live mode (e.g. https://api.hefu.hk/v1 for live)")
    parser.add_argument("--demo-merge", action="store_true", help="Also demonstrate merge_billed_rows() with synthetic PlatformBilledRequest-shaped rows")
    args = parser.parse_args(argv)

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    server = None
    try:
        if not args.live:
            server, _state, mock_base = start_local_mock(cfg)
            base_url = args.base_url or mock_base
        else:
            base_url = args.base_url or cfg["team"]["openai_base_url"]
            # Anthropic in live uses anthropic_base_url_root unless overridden by base_url
            print("LIVE MODE SELECTED: will send real model requests using keys from member env vars and bill the account wallet.", file=sys.stderr)
        report = run_team_calls(
            cfg,
            base_url=base_url,
            live=args.live,
            confirm_live=args.confirm_live_billing,
            check_model_list=not args.no_model_list_check,
        )
        if args.demo_merge:
            # Synthetic rows shaped after documented PlatformBilledRequest (OpenAPI schema), NOT real receipts or invoices.
            synth_rows = []
            for r in report["per_request_records"]:
                synth_rows.append({
                    "request_id": r["request_id_header"],
                    "model_id": r["model"],
                    "input_tokens": r["input_tokens"],
                    "output_tokens": r["output_tokens"],
                    "cached_input_tokens": r["cached_tokens"],
                    "total_tokens": r["input_tokens"] + r["output_tokens"],
                    "billed_amount": r["estimated_cost_snapshot_price"],
                    "standard_amount": r["estimated_cost_snapshot_price"],
                    "discount_amount": "0.000000",
                    "discount_rate": 1.0,
                    "applied_discounts": [],
                    "currency": r["currency"],
                    "billing_status": "settled",
                    "timestamp": "2026-12-29T00:00:00Z",
                })
            if synth_rows:
                extra_pending = dict(synth_rows[-1])
                extra_pending["request_id"] = "req-mock-synthetic-pending-demo"
                extra_pending["billing_status"] = "pending"
                extra_pending["billed_amount"] = None
                synth_rows.append(extra_pending)
            report["synthetic_platform_billing_merge_demo"] = merge_billed_rows(report["per_request_records"], synth_rows)
        if args.out:
            Path(args.out).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        summary_view = {
            "meta": report["meta"],
            "main_wallet_shared_summary": report["main_wallet_shared_summary"],
            "by_member_or_project": report["by_member_or_project"],
            "by_api_key_label": report["by_api_key_label"],
            "by_model": report["by_model"],
            "failure_breakdown": report["failure_breakdown"],
        }
        if "synthetic_platform_billing_merge_demo" in report:
            summary_view["synthetic_platform_billing_merge_demo"] = report["synthetic_platform_billing_merge_demo"]
        print(json.dumps(summary_view, ensure_ascii=False, indent=2))
        return 0
    finally:
        if server is not None:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
