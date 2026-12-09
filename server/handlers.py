"""Shared HTTP request handlers for Titrate local API and Vercel serverless."""
from __future__ import annotations

import datetime as dt
import json
import os
import pathlib
import re
from typing import Any

from engine.coingecko import CoinGeckoClient, CoinGeckoError, load_dotenv
from engine.solana_rpc import SolanaRpcClient
from engine.titration import VERDICT_DISCLAIMER, titrate_pool

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI_CENSUS_PATH = ROOT / "snapshots" / "ui" / "census.json"
BASE58_RE = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")


def _config() -> tuple[str, str, str]:
    env = load_dotenv(ROOT / ".env")
    api_key = (os.environ.get("COINGECKO_API_KEY") or env.get("COINGECKO_API_KEY") or "").strip()
    cg_base = (os.environ.get("COINGECKO_BASE_URL") or env.get("COINGECKO_BASE_URL") or "https://pro-api.coingecko.com/api/v3").strip()
    rpc_url = (os.environ.get("SOLANA_RPC_URL") or env.get("SOLANA_RPC_URL") or "https://api.mainnet-beta.solana.com").strip()
    return api_key, cg_base, rpc_url


def handle_health() -> tuple[int, dict[str, Any]]:
    api_key, _, rpc_url = _config()
    configured = bool(api_key) and "your_coingecko" not in api_key
    return 200, {
        "ok": True,
        "service": "titrate",
        "coingecko_api_key_configured": configured,
        "solana_rpc_configured": bool(rpc_url),
        "attribution": "Data by CoinGecko API",
    }


def handle_census() -> tuple[int, dict[str, Any]]:
    if not UI_CENSUS_PATH.exists():
        return 404, {"error": "Census snapshot not generated yet."}
    return 200, json.loads(UI_CENSUS_PATH.read_text(encoding="utf-8"))


def handle_titrate(
    address: str,
    *,
    cg_client: CoinGeckoClient | None = None,
    rpc_client: SolanaRpcClient | None = None,
) -> tuple[int, dict[str, Any]]:
    addr = address.strip()
    if not BASE58_RE.match(addr):
        return 400, {"error": "Enter a valid Solana pool address or token mint (base58, 32-44 chars)."}

    api_key, cg_base, rpc_url = _config()
    if cg_client is None and (not api_key or "your_coingecko" in api_key):
        return 503, {"error": "Server COINGECKO_API_KEY is not configured."}

    cg = cg_client or CoinGeckoClient(api_key=api_key, base_url=cg_base, timeout=15.0)
    rpc = rpc_client or SolanaRpcClient(rpc_url=rpc_url, timeout=10.0)

    resolved_via = "pool"
    pool_payload: Any = None
    try:
        pool_payload, p_rid = cg.pool_details(addr, allow_404=True)
    except CoinGeckoError as exc:
        return (exc.status if exc.status in (400, 404, 429) else 502), {"error": str(exc)}

    if not isinstance(pool_payload, dict) or not pool_payload.get("data"):
        # Try interpreting input as a Solana SPL token mint
        try:
            tp_payload, _ = cg.token_pools(addr, allow_404=True)
        except CoinGeckoError as exc:
            return (exc.status if exc.status in (400, 404, 429) else 502), {"error": str(exc)}
        candidates = (tp_payload or {}).get("data") or []
        if not candidates:
            return 404, {"error": f"No Solana pool or active pools found for address {addr}."}
        # Pick highest-24h-volume pool for that token mint
        candidates.sort(
            key=lambda x: -float((((x.get("attributes") or {}).get("volume_usd") or {}).get("h24")) or 0.0)
        )
        best_addr = str((candidates[0].get("attributes") or {}).get("address") or "")
        if not best_addr:
            return 404, {"error": f"Could not resolve liquidity pool for mint {addr}."}
        pool_payload, p_rid = cg.pool_details(best_addr, allow_404=False)
        resolved_via = "token_mint"
        addr = best_addr

    try:
        trades_payload, tr_rid = cg.pool_trades(addr, include_anomalous=True)
    except CoinGeckoError as exc:
        return (exc.status if exc.status in (400, 404, 429) else 502), {"error": str(exc)}

    base_rel = (((pool_payload.get("data") or {}).get("relationships") or {}).get("base_token") or {}).get("data") or {}
    base_id = str(base_rel.get("id") or "")
    base_mint = base_id.split("_", 1)[1] if "_" in base_id else base_id

    tok_info: dict[str, Any] | None = None
    top_holders: dict[str, Any] | None = None
    if base_mint:
        try:
            ti, _ = cg.token_info(base_mint, allow_404=True)
            if isinstance(ti, dict) and ti.get("data"):
                tok_info = ti
        except CoinGeckoError:
            tok_info = None
        try:
            th, _ = cg.token_top_holders(base_mint, allow_404=True)
            if isinstance(th, dict) and th.get("data"):
                top_holders = th
        except CoinGeckoError:
            top_holders = None

    # Best-effort Solana Mainnet RPC confirmation on most recent swap
    rpc_checks: list[dict[str, Any]] = []
    trades_list = (trades_payload or {}).get("data") or []
    if trades_list:
        first_attr = trades_list[0].get("attributes") or {}
        sig = str(first_attr.get("tx_hash") or "")
        expected = str(first_attr.get("tx_from_address") or "")
        if sig and expected:
            rpc_res, _ = rpc.verify_swap_signer(sig, expected)
            rpc_checks.append(rpc_res)

    receipts = cg.receipts + rpc.receipts
    result = titrate_pool(
        pool_payload,
        trades_payload,
        token_info=tok_info,
        top_holders=top_holders,
        rpc_checks=rpc_checks,
        receipt_ids=[r["id"] for r in receipts],
    )

    return 200, {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "attribution": "Data by CoinGecko API",
        "disclaimer": VERDICT_DISCLAIMER,
        "resolved_via": resolved_via,
        "pool": result,
        "total_receipts": len(receipts),
        "receipts": receipts,
    }
