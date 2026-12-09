#!/usr/bin/env python3
"""Offline cryptographic & deterministic verifier for Titrate census bundles.

Zero network calls, zero API keys.
Verifies:
  1. SHA-256 hash of every raw CoinGecko & Solana RPC receipt
  2. Row-by-row deterministic recomputation of all pools, venue leaderboard, and headline metrics
  3. RFC 8032 Ed25519 signature attestation over canonical bundle metrics + receipt hashes
Usage:
    python verify_census.py snapshots/full/census.full.json
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import sys
from typing import Any

from engine.ed25519 import build_census_signing_payload, verify as ed25519_verify
from engine.solana_rpc import parse_rpc_transaction
from engine.titration import build_venue_leaderboard, compute_headline_metrics, titrate_pool


def _locate_pool_meta(raw_payload: dict[str, Any], pool_address: str) -> dict[str, Any]:
    data = raw_payload.get("data")
    if isinstance(data, dict):
        return raw_payload
    if isinstance(data, list):
        for item in data:
            if ((item.get("attributes") or {}).get("address") or "") == pool_address:
                return item
    raise ValueError(f"Pool address {pool_address} not found in referenced raw_input")


def verify_bundle(bundle: dict[str, Any]) -> tuple[bool, list[str], dict[str, Any]]:
    """Verify every SHA-256 receipt hash, Ed25519 signature, and deterministic metrics."""
    errors: list[str] = []
    receipts: list[dict[str, Any]] = bundle.get("receipts") or []
    raw_inputs: dict[str, str] = bundle.get("raw_inputs") or {}

    if not receipts:
        errors.append("Bundle contains zero receipts.")
    if not raw_inputs:
        errors.append("Bundle contains zero raw_inputs (cannot verify offline).")

    # 1. Verify SHA-256 of every receipt against raw_inputs UTF-8 payload
    sha_matched = 0
    for rec in receipts:
        rid = str(rec.get("id") or "")
        expected_sha = str(rec.get("sha256") or "")
        if rid not in raw_inputs:
            errors.append(f"Missing raw_input for receipt {rid}")
            continue
        actual_sha = hashlib.sha256(raw_inputs[rid].encode("utf-8")).hexdigest()
        if actual_sha != expected_sha:
            errors.append(f"SHA-256 mismatch on {rid}: expected {expected_sha}, got {actual_sha}")
        else:
            sha_matched += 1

    # 2. Deterministically recompute every pool titration + leaderboard + headline
    stored_pools: list[dict[str, Any]] = bundle.get("pools") or []
    parsed_cache: dict[str, Any] = {}

    def _get_json(rid: str) -> Any:
        if rid not in parsed_cache:
            parsed_cache[rid] = json.loads(raw_inputs[rid]) if rid in raw_inputs else {}
        return parsed_cache[rid]

    recomputed_pools: list[dict[str, Any]] = []
    pools_matched = 0

    compare_keys = [
        "pool_address",
        "pool_dex",
        "h24_volume_usd",
        "reserve_usd",
        "turnover_24h",
        "sampled_trades",
        "sampled_volume_usd",
        "anomalous_trade_count",
        "anomalous_trade_pct",
        "anomalous_volume_pct",
        "unique_wallets",
        "top5_wallet_share_pct",
        "hhi",
        "effective_traders",
        "recycled_volume_usd",
        "recycled_volume_pct",
        "mean_wallet_churn_pct",
        "net_flow_pct",
        "non_organic_volume_usd",
        "non_organic_volume_pct",
        "adjusted_h24_volume_usd",
        "authenticity_score",
        "verdict",
        "rpc_checks",
    ]

    for sp in stored_pools:
        refs = sp.get("source_refs") or {}
        meta_rid = str(refs.get("pool_meta_receipt_id") or "")
        trades_rid = str(refs.get("trades_receipt_id") or "")
        if meta_rid not in raw_inputs or trades_rid not in raw_inputs:
            errors.append(f"Missing source_refs raw_inputs for pool {sp.get('pool_address')}")
            continue

        pool_meta = _locate_pool_meta(_get_json(meta_rid), str(sp.get("pool_address") or ""))
        trades_payload = _get_json(trades_rid)

        tok_rid = refs.get("token_info_receipt_id")
        tok_payload = _get_json(tok_rid) if tok_rid and tok_rid in raw_inputs else None

        hold_rid = refs.get("top_holders_receipt_id")
        hold_payload = _get_json(hold_rid) if hold_rid and hold_rid in raw_inputs else None

        rpc_checks: list[dict[str, Any]] = []
        for rpc_ref in refs.get("rpc_checks") or []:
            r_rid = str(rpc_ref.get("receipt_id") or "")
            if r_rid in raw_inputs:
                rpc_checks.append(
                    parse_rpc_transaction(
                        _get_json(r_rid),
                        str(rpc_ref.get("tx_hash") or ""),
                        str(rpc_ref.get("expected_tx_from") or ""),
                    )
                )

        r_ids = [x for x in [meta_rid, trades_rid, tok_rid, hold_rid] if x] + [
            str(x.get("receipt_id")) for x in (refs.get("rpc_checks") or []) if x.get("receipt_id")
        ]
        recomputed = titrate_pool(
            pool_meta,
            trades_payload,
            token_info=tok_payload,
            top_holders=hold_payload,
            rpc_checks=rpc_checks,
            receipt_ids=r_ids,
        )
        recomputed["source_refs"] = refs
        recomputed_pools.append(recomputed)

        pool_diff = [k for k in compare_keys if recomputed.get(k) != sp.get(k)]
        if pool_diff:
            errors.append(f"Pool {sp.get('pool_address')} recomputation mismatch on fields: {pool_diff}")
        else:
            pools_matched += 1

    re_lb = build_venue_leaderboard(recomputed_pools)
    re_hl = compute_headline_metrics(recomputed_pools, re_lb)

    if re_lb != (bundle.get("venue_leaderboard") or []):
        errors.append("venue_leaderboard mismatch against deterministic recomputation.")
    if re_hl != (bundle.get("headline_metrics") or {}):
        errors.append("headline_metrics mismatch against deterministic recomputation.")

    # 3. Verify Ed25519 attestation over canonical bundle metrics + receipt hashes
    att = bundle.get("ed25519_attestation")
    ed25519_ok = False
    if not isinstance(att, dict):
        errors.append("Missing ed25519_attestation in bundle.")
    else:
        try:
            pk = bytes.fromhex(str(att.get("public_key_hex") or ""))
            sig = bytes.fromhex(str(att.get("signature_hex") or ""))
            payload_bytes = build_census_signing_payload(bundle)
            actual_payload_sha = hashlib.sha256(payload_bytes).hexdigest()
            if actual_payload_sha != str(att.get("payload_sha256") or ""):
                errors.append("Ed25519 payload_sha256 mismatch.")
            elif not ed25519_verify(payload_bytes, sig, pk):
                errors.append("Ed25519 signature verification FAILED.")
            else:
                ed25519_ok = True
        except ValueError as exc:
            errors.append(f"Invalid Ed25519 attestation encoding: {exc}")

    summary = {
        "pools_verified": pools_matched,
        "total_pools": len(stored_pools),
        "sha256_matched": sha_matched,
        "total_receipts": len(receipts),
        "ed25519_verified": ed25519_ok,
        "verdicts": re_hl.get("verdict_counts") or {},
    }
    return len(errors) == 0, errors, summary


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python verify_census.py <snapshots/full/census.full.json>")
        return 2
    path = pathlib.Path(sys.argv[1])
    if not path.exists():
        print(f"[FAIL] File not found: {path}")
        return 2
    bundle = json.loads(path.read_text(encoding="utf-8"))
    ok, errs, summary = verify_bundle(bundle)
    if ok:
        print(
            f"[PASS] pools={summary['pools_verified']}/{summary['total_pools']} verified | "
            f"receipts={summary['sha256_matched']}/{summary['total_receipts']} SHA-256 matched | "
            f"ed25519=VALID | verdicts={json.dumps(summary['verdicts'])}"
        )
        return 0
    print(f"[FAIL] {len(errs)} verification error(s):")
    for e in errs[:15]:
        print(f"  - {e}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
