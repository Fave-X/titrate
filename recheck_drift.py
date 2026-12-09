#!/usr/bin/env python3
"""Recheck 6 representative census pools live to measure capture-vs-live drift
and fixed-60-minute /trades/range comparability.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import pathlib
from typing import Any

from engine.coingecko import CoinGeckoClient, CoinGeckoError, load_dotenv
from engine.titration import titrate_pool

ROOT = pathlib.Path(__file__).resolve().parent


def _iso_to_epoch(iso_ts: str | None) -> int | None:
    if not iso_ts:
        return None
    try:
        return int(dt.datetime.fromisoformat(iso_ts.replace("Z", "+00:00")).timestamp())
    except ValueError:
        return None


def main() -> int:
    env = load_dotenv(ROOT / ".env")
    api_key = os.environ.get("COINGECKO_API_KEY") or env.get("COINGECKO_API_KEY", "")
    cg_base = os.environ.get("COINGECKO_BASE_URL") or env.get("COINGECKO_BASE_URL") or "https://pro-api.coingecko.com/api/v3"
    if not api_key or "your_coingecko" in api_key:
        raise RuntimeError("COINGECKO_API_KEY missing in .env / environment.")

    census = json.loads((ROOT / "snapshots" / "ui" / "census.json").read_text(encoding="utf-8"))
    by_addr = {p["pool_address"]: p for p in census["pools"]}

    # Pick 6 diverse pools across DEXs & signals
    wanted = [
        "3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf",  # Poppy / SOL (pumpswap)
        "7cHQ9M2WHuWRkWL6T1XQgyikN7Y55fzgCE515j3U8Hq",  # AU79 / SOL (pumpswap artifact)
        "ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6",  # GRINDOOR / SOL (pumpswap organic)
        "FJs4LN9SpSUW5gdePMbBitncsLfh7ZvE7r4XaVUQ7LXt",  # ANT / USDC (meteora)
    ]
    targets = [by_addr[a] for a in wanted if a in by_addr]
    for dex_pick in ("raydium-clmm", "orca"):
        match = next(
            (p for p in census["pools"] if p["pool_dex"] == dex_pick and p["pool_address"] not in {t["pool_address"] for t in targets}),
            None,
        )
        if match:
            targets.append(match)

    cg = CoinGeckoClient(api_key=api_key, base_url=cg_base, timeout=15.0)
    rows: list[dict[str, Any]] = []

    for idx, cap in enumerate(targets[:6]):
        addr = cap["pool_address"]
        try:
            pmeta, _ = cg.pool_details(addr)
            live_tr, _ = cg.pool_trades(addr, include_anomalous=True)
        except CoinGeckoError as exc:
            print(f"[warn] drift recheck failed for {addr}: {exc}")
            continue

        live = titrate_pool(pmeta, live_tr)

        fixed_60m: dict[str, Any] | None = None
        if idx < 3:
            end_ep = _iso_to_epoch(live.get("window_end_utc"))
            if end_ep:
                try:
                    rng_payload, _ = cg.pool_trades_range(addr, end_ep - 3600, end_ep, include_anomalous=True)
                    rng_tit = titrate_pool(pmeta, rng_payload)
                    fixed_60m = {
                        "window_sec": 3600,
                        "trades": rng_tit["sampled_trades"],
                        "unique_wallets": rng_tit["unique_wallets"],
                        "non_organic_pct": rng_tit["non_organic_volume_pct"],
                    }
                except CoinGeckoError:
                    fixed_60m = None

        rows.append(
            {
                "pool_address": addr,
                "pool_name": cap["pool_name"],
                "pool_dex": cap["pool_dex"],
                "capture_time_utc": census["generated_at"],
                "live_time_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "capture_signal": cap["verdict"],
                "live_signal": live["verdict"],
                "capture_wallets": cap["unique_wallets"],
                "live_wallets": live["unique_wallets"],
                "delta_wallets": live["unique_wallets"] - cap["unique_wallets"],
                "capture_non_organic_pct": cap["non_organic_volume_pct"],
                "live_non_organic_pct": live["non_organic_volume_pct"],
                "delta_non_organic_pct": round(live["non_organic_volume_pct"] - cap["non_organic_volume_pct"], 2),
                "capture_anomalous_pct": cap["anomalous_trade_pct"],
                "live_anomalous_pct": live["anomalous_trade_pct"],
                "fixed_60m": fixed_60m,
            }
        )
        print(
            f"[drift] {cap['pool_name']:16s} ({cap['pool_dex']:12s}) | "
            f"{cap['verdict']}->{live['verdict']} | wallets {cap['unique_wallets']}->{live['unique_wallets']} | "
            f"non_org {cap['non_organic_volume_pct']}%->{live['non_organic_volume_pct']}%"
        )

    out = {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "baseline_capture_at": census["generated_at"],
        "attribution": "Data by CoinGecko API",
        "rows": rows,
        "total_receipts": len(cg.receipts),
        "receipts": cg.receipts,
    }
    text = json.dumps(out, indent=2)
    (ROOT / "snapshots" / "ui" / "recheck_drift.json").write_text(text, encoding="utf-8")
    (ROOT / "frontend" / "public" / "snapshots" / "recheck_drift.json").write_text(text, encoding="utf-8")
    print(f"DRIFT_COMPLETE rows={len(rows)} receipts={len(cg.receipts)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
