#!/usr/bin/env python3
"""Collect a stratified multi-DEX Solana Long-Tail Volume Authenticity Census.

Pulls up to `--max-pools` Solana pools across 5 megafilter cohorts (high-volume
long-tail, high-tx-count, Meteora, Raydium/CLMM, Orca/PancakeSwap), fetches up to
300 trades (?include_anomalous=true) per pool, confirms sampled swap signers via
Solana Mainnet RPC, and writes both verifiable full & lightweight UI bundles.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import pathlib
from typing import Any

from engine.coingecko import CoinGeckoClient, CoinGeckoError, load_dotenv
from engine.ed25519 import build_census_signing_payload, public_key_from_seed, sign
from engine.solana_rpc import SolanaRpcClient
from engine.titration import (
    VERDICT_DISCLAIMER,
    build_venue_leaderboard,
    compute_headline_metrics,
    titrate_pool,
)

ROOT = pathlib.Path(__file__).resolve().parent


def project_ui_pool(pool: dict[str, Any]) -> dict[str, Any]:
    """Keep all analytical fields needed by UI while stripping internal source_refs."""
    out = dict(pool)
    out.pop("source_refs", None)
    return out


def collect_census(*, max_pools: int = 65, rpc_checks_limit: int = 12) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run live CoinGecko + Solana RPC census collection and return (full_bundle, ui_bundle)."""
    env = load_dotenv(ROOT / ".env")
    api_key = os.environ.get("COINGECKO_API_KEY") or env.get("COINGECKO_API_KEY", "")
    cg_base = os.environ.get("COINGECKO_BASE_URL") or env.get("COINGECKO_BASE_URL") or "https://pro-api.coingecko.com/api/v3"
    rpc_url = os.environ.get("SOLANA_RPC_URL") or env.get("SOLANA_RPC_URL") or "https://api.mainnet-beta.solana.com"
    if not api_key or "your_coingecko" in api_key:
        raise RuntimeError("COINGECKO_API_KEY missing in .env / environment.")

    cg = CoinGeckoClient(api_key=api_key, base_url=cg_base, timeout=15.0)
    rpc = SolanaRpcClient(rpc_url=rpc_url, timeout=12.0)

    cohorts: list[tuple[str, dict[str, Any], int]] = [
        ("high_vol_longtail", {"sort": "h24_volume_usd_desc", "fdv_usd_max": 50_000_000, "h24_volume_usd_min": 50_000}, 16),
        ("high_tx_count", {"sort": "h24_tx_count_desc"}, 12),
        ("meteora", {"dexes": "meteora,meteora-damm-v2", "sort": "h24_volume_usd_desc", "fdv_usd_max": 100_000_000, "h24_volume_usd_min": 10_000}, 14),
        ("raydium", {"dexes": "raydium,raydium-clmm", "sort": "h24_volume_usd_desc", "fdv_usd_max": 100_000_000, "h24_volume_usd_min": 10_000}, 14),
        ("orca_pancakeswap", {"dexes": "orca,pancakeswap-v3-solana", "sort": "h24_volume_usd_desc", "fdv_usd_max": 100_000_000, "h24_volume_usd_min": 10_000}, 14),
    ]

    selected: list[tuple[str, dict[str, Any], str]] = []
    seen_addrs: set[str] = set()

    for cohort_name, kwargs, cap in cohorts:
        payload, mf_rid = cg.megafilter_pools(page=1, **kwargs)
        added = 0
        for row in (payload or {}).get("data") or []:
            addr = str((row.get("attributes") or {}).get("address") or "")
            if not addr or addr in seen_addrs:
                continue
            seen_addrs.add(addr)
            selected.append((cohort_name, row, mf_rid))
            added += 1
            if added >= cap or len(selected) >= max_pools:
                break
        print(f"[cohort:{cohort_name}] selected={added} (total={len(selected)})")
        if len(selected) >= max_pools:
            break

    raw_trades_by_pool: dict[str, list[dict[str, Any]]] = {}
    scored_pools: list[dict[str, Any]] = []

    for idx, (_cohort_name, pool_row, mf_rid) in enumerate(selected, start=1):
        addr = str((pool_row.get("attributes") or {}).get("address") or "")
        try:
            trades_payload, tr_rid = cg.pool_trades(addr, include_anomalous=True)
        except CoinGeckoError as exc:
            print(f"[warn] pool {addr} trades failed: {exc}")
            continue

        raw_trades_by_pool[addr] = (trades_payload or {}).get("data") or []
        res = titrate_pool(pool_row, trades_payload, rpc_checks=[], receipt_ids=[mf_rid, tr_rid])
        res["source_refs"] = {
            "pool_meta_receipt_id": mf_rid,
            "trades_receipt_id": tr_rid,
            "rpc_checks": [],
        }
        scored_pools.append(res)
        if idx % 10 == 0 or idx == len(selected):
            print(f"[progress] {idx}/{len(selected)} pools titrated")

    # Select diverse pools for Solana Mainnet RPC signer confirmation (spread across DEXs & verdicts)
    rpc_targets: list[dict[str, Any]] = []
    used_dex_count: dict[str, int] = {}
    # Prioritize concentrated & anomalous pools first, up to 3 per DEX
    prioritized = sorted(
        scored_pools,
        key=lambda p: (
            0 if p["verdict"] in ("CONCENTRATED-CHURN", "ARTIFACT-POLLUTED") else (1 if p["verdict"] == "CONCENTRATED-FLOW" else 2),
            p["authenticity_score"],
        ),
    )
    for pool in prioritized:
        if len(rpc_targets) >= rpc_checks_limit:
            break
        dex = pool["pool_dex"]
        if used_dex_count.get(dex, 0) >= 3:
            continue
        if not raw_trades_by_pool.get(pool["pool_address"]):
            continue
        used_dex_count[dex] = used_dex_count.get(dex, 0) + 1
        rpc_targets.append(pool)

    for pool in rpc_targets:
        trades = raw_trades_by_pool[pool["pool_address"]]
        sample_trade = trades[0].get("attributes") or {}
        sig = str(sample_trade.get("tx_hash") or "")
        expected = str(sample_trade.get("tx_from_address") or "")
        if not sig or not expected:
            continue
        rpc_res, rpc_rid = rpc.verify_swap_signer(sig, expected)
        pool["rpc_checks"].append(rpc_res)
        pool["receipt_ids"].append(rpc_rid)
        pool["source_refs"]["rpc_checks"].append(
            {"receipt_id": rpc_rid, "tx_hash": sig, "expected_tx_from": expected}
        )

    scored_pools.sort(key=lambda p: (-p["h24_volume_usd"], p["pool_address"]))
    leaderboard = build_venue_leaderboard(scored_pools)
    headline = compute_headline_metrics(scored_pools, leaderboard)
    all_receipts = cg.receipts + rpc.receipts
    all_raw = {**cg.raw_inputs, **rpc.raw_inputs}
    generated_at = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    common = {
        "schema_version": "1.0.0",
        "generated_at": generated_at,
        "attribution": "Data by CoinGecko API",
        "disclaimer": VERDICT_DISCLAIMER,
        "sample_window_disclosure": (
            "Each pool audit examines CoinGecko's latest 300-swap /trades?include_anomalous=true "
            "window rather than full 24h swap history, and reports structural concentration/churn "
            "data signals without alleging trader intent."
        ),
        "headline_metrics": headline,
        "venue_leaderboard": leaderboard,
        "total_receipts": len(all_receipts),
        "receipts": all_receipts,
    }

    # Sign canonical bundle with ephemeral 32-byte seed in memory (private seed is never written)
    seed = os.urandom(32)
    payload_bytes = build_census_signing_payload(common)
    common["ed25519_attestation"] = {
        "algorithm": "Ed25519",
        "public_key_hex": public_key_from_seed(seed).hex(),
        "signature_hex": sign(payload_bytes, seed).hex(),
        "payload_sha256": hashlib.sha256(payload_bytes).hexdigest(),
    }

    full_bundle = {
        **common,
        "pools": scored_pools,
        "raw_inputs": all_raw,
    }
    ui_bundle = {
        **common,
        "pools": [project_ui_pool(p) for p in scored_pools],
    }
    return full_bundle, ui_bundle


def main() -> int:
    ap = argparse.ArgumentParser(description="Run Titrate Solana Volume Authenticity Census")
    ap.add_argument("--max-pools", type=int, default=65)
    ap.add_argument("--rpc-checks", type=int, default=12)
    args = ap.parse_args()

    full_bundle, ui_bundle = collect_census(max_pools=args.max_pools, rpc_checks_limit=args.rpc_checks)

    full_path = ROOT / "snapshots" / "full" / "census.full.json"
    ui_path = ROOT / "snapshots" / "ui" / "census.json"
    full_path.parent.mkdir(parents=True, exist_ok=True)
    ui_path.parent.mkdir(parents=True, exist_ok=True)

    full_path.write_text(json.dumps(full_bundle, indent=2), encoding="utf-8")
    ui_path.write_text(json.dumps(ui_bundle, indent=2), encoding="utf-8")

    hl = full_bundle["headline_metrics"]
    print(
        f"CENSUS_COMPLETE pools={hl['scored_pools']}/{hl['total_pools']} | "
        f"h24=${hl['total_reported_h24_volume_usd']:,.0f} | "
        f"recycled={hl['recycled_volume_share_pct']}% | "
        f"anomalous_trades={hl['anomalous_trade_share_pct']}% | "
        f"under_35_wallets={hl['pct_pools_under_35_wallets']}% | "
        f"receipts={full_bundle['total_receipts']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
