#!/usr/bin/env python3
"""Offline unit tests for run_synthetic.py. No external network or billing is ever used."""

from __future__ import annotations

import copy
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import run_synthetic as rs  # noqa: E402


class SyntheticTeamExampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.cfg = json.loads((HERE / "team.example.json").read_text(encoding="utf-8"))

    def run_mock(self, mutate=None, timeout_override=5.0):
        cfg = copy.deepcopy(self.cfg)
        server, state, base_url = rs.start_local_mock(cfg)
        try:
            if mutate:
                mutate(cfg, state)
            report = rs.run_team_calls(cfg, base_url=base_url, live=False, timeout_override=timeout_override)
        finally:
            server.shutdown()
            server.server_close()
        return report, state

    def test_three_protocols_run_offline_mock_and_use_x_request_id_header(self):
        report, state = self.run_mock()
        summary = report["main_wallet_shared_summary"]
        self.assertEqual(summary["successful_calls"], 3)
        self.assertEqual(summary["failed_calls"], 0)
        self.assertFalse(report["meta"]["any_external_http"])
        self.assertFalse(report["meta"]["live_mode"])
        protocols = {r["protocol"] for r in report["per_request_records"]}
        self.assertEqual(protocols, {"chat", "responses", "anthropic"})
        for r in report["per_request_records"]:
            self.assertTrue(r["request_id_header"].startswith("req-mock-synthetic-"))
            # Billing reconciliation key is X-Request-ID header, distinct from model completion id
            self.assertNotEqual(r["request_id_header"], r["completion_id"])
            self.assertEqual(r["source"], "local_synthetic_mock")
            self.assertGreater(r["input_tokens"], 0)
            self.assertGreater(r["output_tokens"], 0)
        self.assertEqual(state.inference_calls_received, 3)

    def test_report_contains_no_raw_mock_keys_and_only_synthetic_identity_data(self):
        report, _ = self.run_mock()
        blob = json.dumps(report, ensure_ascii=False)
        for m in self.cfg["members"]:
            self.assertNotIn(m["mock_key"], blob)
            self.assertTrue(m["email"].endswith("@example.com"))
            self.assertIn(m["email"], blob)
        self.assertNotIn("OPENAI_API_KEY", blob)

    def test_merge_billed_rows_settles_only_settled_status_and_matches_by_request_id(self):
        report, _ = self.run_mock()
        recs = report["per_request_records"]
        rows = []
        for i, r in enumerate(recs):
            rows.append({
                "request_id": r["request_id_header"],
                "model_id": r["model"],
                "input_tokens": r["input_tokens"],
                "output_tokens": r["output_tokens"],
                "billed_amount": "0.010000" if i == 0 else ("0.020000" if i == 1 else None),
                "currency": "USD",
                "billing_status": "settled" if i == 0 else ("settled" if i == 1 else "pending"),
                "timestamp": "2026-12-29T00:00:00Z",
            })
        merged = rs.merge_billed_rows(recs, rows)
        expected_sum = f"{rs.money('0.01') + rs.money('0.02'):.6f}"
        total_settled = sum(rs.money(v) for v in merged["settled_amount_by_member"].values())
        self.assertEqual(total_settled, rs.money(expected_sum))
        self.assertEqual(merged["pending_or_unsettled_count"], 1)
        self.assertEqual(merged["platform_only_row_count"], 0)
        extra_pending = dict(rows[2], request_id="req-platform-only-pending")
        extra_merged = rs.merge_billed_rows(recs, rows[:2] + [extra_pending])
        self.assertEqual(extra_merged["platform_only_row_count"], 1)
        self.assertEqual(extra_merged["pending_or_unsettled_count"], 2)
        # Using completion id instead of X-Request-ID must not match
        wrong_rows = [{**p, "request_id": rec["completion_id"]} for p, rec in zip(rows, recs)]
        wrong = rs.merge_billed_rows(recs, wrong_rows)
        self.assertTrue(all(not m["matched_platform_row"] for m in wrong["merged"]))

    def test_401_error_classified_auth_without_retry_and_without_request_id(self):
        key = self.cfg["members"][1]["mock_key"]

        def mutate(cfg, state):
            state.injected[key].append((401, {"error": {"message": "invalid key", "type": "authentication_error", "code": None, "param": None}}, {}))

        report, _ = self.run_mock(mutate)
        summary = report["main_wallet_shared_summary"]
        self.assertEqual(summary["successful_calls"], 2)
        self.assertEqual(summary["failed_calls"], 1)
        details = report["failure_breakdown"]["details"]
        self.assertEqual(details[0]["error_kind"], "auth_error")
        self.assertFalse(details[0]["retry_recommended"])
        self.assertEqual(details[0]["http_status"], 401)

    def test_402_three_layer_hint_no_retry(self):
        def mutate(cfg, state):
            # Exhaust subaccount spending limit on member 1 while wallet still has funds
            state.used_by_member[cfg["members"][0]["external_id"]] = rs.money("20.000000")

        report, state = self.run_mock(mutate)
        details = report["failure_breakdown"]["details"]
        self.assertEqual(len(details), 1)
        self.assertEqual(details[0]["http_status"], 402)
        self.assertEqual(details[0]["error_kind"], "balance_or_quota_error")
        self.assertFalse(details[0]["retry_recommended"])
        self.assertIn("shared main wallet", details[0]["hint"])
        self.assertIn("spending_limit", details[0]["hint"])
        self.assertGreater(state.wallet_balance_usd, rs.money("90"))  # wallet was not the binding constraint

    def test_429_surfaces_retry_after_and_never_auto_retries(self):
        key = self.cfg["members"][2]["mock_key"]

        def mutate(cfg, state):
            state.injected[key].append((429, {"error": {"message": "rate limit", "type": "rate_limit_error"}}, {"Retry-After": "7"}))

        report, state = self.run_mock(mutate)
        details = report["failure_breakdown"]["details"]
        self.assertEqual(len(details), 1)
        self.assertEqual(details[0]["error_kind"], "rate_limit")
        self.assertEqual(str(details[0]["retry_after"]), "7")
        self.assertFalse(details[0]["retry_recommended"])
        # 3 members, only 3 total inference calls: 429 was NOT retried automatically
        self.assertEqual(state.inference_calls_received, 3)

    def test_free_models_preflight_blocks_unknown_model_before_inference(self):
        def mutate(cfg, state):
            cfg["members"][0]["model"] = "nonexistent-model-not-in-mock-catalog"

        report, state = self.run_mock(mutate)
        skipped = report["meta"]["pre_call_skipped_invalid_models"]
        self.assertEqual(len(skipped), 1)
        self.assertEqual(skipped[0]["model"], "nonexistent-model-not-in-mock-catalog")
        self.assertEqual(state.inference_calls_received, 2)

    def test_live_mode_refuses_without_confirm_flag_or_env_key(self):
        with self.assertRaises(SystemExit):
            rs.run_team_calls(copy.deepcopy(self.cfg), live=True, confirm_live=False)
        # Live with confirm flag but missing env key must fail before any HTTP call
        clean_env = {k: v for k, v in os.environ.items() if not k.startswith("DOC_TEAM_")}
        orig = os.environ.copy()
        try:
            os.environ.clear()
            os.environ.update(clean_env)
            with self.assertRaises(SystemExit):
                rs.run_team_calls(copy.deepcopy(self.cfg), live=True, confirm_live=True, timeout_override=1)
        finally:
            os.environ.clear()
            os.environ.update(orig)

    def test_cli_entrypoint_runs_out_of_the_box(self):
        proc = subprocess.run([sys.executable, str(HERE / "run_synthetic.py"), "--demo-merge"], capture_output=True, text=True, timeout=30)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr[:500])
        data = json.loads(proc.stdout)
        self.assertEqual(data["main_wallet_shared_summary"]["successful_calls"], 3)
        self.assertIn("synthetic_platform_billing_merge_demo", data)
        self.assertEqual(data["meta"]["any_external_http"], False)


if __name__ == "__main__":
    unittest.main(verbosity=2)
