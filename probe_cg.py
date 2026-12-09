#!/usr/bin/env python3
"""Day-1 Live Schema Probe for Titrate (CoinGecko Analyst API + Solana Mainnet RPC).

Pure Python 3.10+ stdlib. Never prints or writes the API key into receipts.
Saves SHA-256 receipts, latency, HTTP status, schema summaries, and sanitized
`$COINGECKO_API_KEY` curl commands into evidence/probe/manifest.json.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import pathlib
import time
import urllib.error
import urllib.request
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent
ENV_PATH = ROOT / ".env"
PROBE_DIR = ROOT / "evidence" / "probe"


def load_dotenv(path: pathlib.Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.exists():
        return out
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def sanitize_text(text: str, secret: str) -> str:
    if not secret:
        return text
    return text.replace(secret, "$COINGECKO_API_KEY")


def canonical_curl(url: str, method: str = "GET", rpc_body: str | None = None) -> str:
    if rpc_body is not None:
        return (
            f'curl -sS -X {method} -H "Content-Type: application/json" '
            f"--data '{rpc_body}' \"$SOLANA_RPC_URL\""
        )
    return f'curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" "{url}"'


def fetch_json(
    url: str,
    headers: dict[str, str] | None = None,
    data: bytes | None = None,
    timeout: float = 20.0,
) -> tuple[int, float, bytes, Any]:
    req = urllib.request.Request(url, headers=headers or {}, data=data)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            ms = round((time.perf_counter() - t0) * 1000.0, 2)
            parsed = json.loads(raw.decode("utf-8", "replace"))
            return int(resp.status), ms, raw, parsed
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        ms = round((time.perf_counter() - t0) * 1000.0, 2)
        try:
            parsed = json.loads(raw.decode("utf-8", "replace"))
        except Exception:
            parsed = {"raw_error": raw.decode("utf-8", "replace")[:400]}
        return int(exc.code), ms, raw, parsed


def extract_dex_ids(payload: Any) -> list[str]:
    if not isinstance(payload, dict):
        return []
    seen: list[str] = []
    for row in payload.get("data") or []:
        dex = ((row.get("relationships") or {}).get("dex") or {}).get("data") or {}
        did = dex.get("id")
        if did and did not in seen:
            seen.append(did)
    return seen


def summarize_payload(probe_id: str, parsed: Any) -> dict[str, Any]:
    if not isinstance(parsed, dict):
        return {"type": type(parsed).__name__}
    if "error_message" in str(parsed)[:200] or "status" in parsed:
        st = parsed.get("status")
        if isinstance(st, dict) and st.get("error_message"):
            return {"error_code": st.get("error_code"), "error_message": st.get("error_message")}
    data = parsed.get("data")
    if isinstance(data, list):
        first_attr_keys = sorted(data[0].get("attributes", {}).keys()) if data and isinstance(data[0], dict) else []
        out: dict[str, Any] = {
            "count": len(data),
            "top_keys": sorted(parsed.keys()),
            "first_attr_keys": first_attr_keys,
        }
        dexes = extract_dex_ids(parsed)
        if dexes:
            out["dex_ids"] = dexes
        if "trades" in probe_id:
            ano_count = sum(1 for r in data if (r.get("attributes") or {}).get("is_anomalous"))
            wallets = len({(r.get("attributes") or {}).get("tx_from_address") for r in data if (r.get("attributes") or {}).get("tx_from_address")})
            out["anomalous_count"] = ano_count
            out["unique_wallets"] = wallets
        return out
    if isinstance(data, dict):
        attrs = data.get("attributes") or {}
        return {
            "top_keys": sorted(parsed.keys()),
            "data_type": data.get("type"),
            "attr_keys": sorted(attrs.keys()) if isinstance(attrs, dict) else [],
        }
    return {"top_keys": sorted(parsed.keys())}


def save_receipt(
    *,
    probe_id: str,
    source: str,
    endpoint: str,
    url: str,
    status: int,
    latency_ms: float,
    raw: bytes,
    parsed: Any,
    secret: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    sha = hashlib.sha256(raw).hexdigest()
    curl_str = sanitize_text(canonical_curl(url), secret)
    schema = summarize_payload(probe_id, parsed)
    if extra:
        schema.update(extra)
    receipt = {
        "id": probe_id,
        "source": source,
        "endpoint": endpoint,
        "http_status": status,
        "latency_ms": latency_ms,
        "sha256": sha,
        "sanitized_curl": curl_str,
        "schema_summary": schema,
        "captured_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    (PROBE_DIR / f"{probe_id}.json").write_text(
        json.dumps({"receipt": receipt, "sample_response": parsed}, indent=2),
        encoding="utf-8",
    )
    return receipt


def rpc_get_tx(rpc_url: str, sig: str) -> tuple[int, float, bytes, dict[str, Any]]:
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getTransaction",
        "params": [sig, {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 0}],
    }
    raw_req = json.dumps(payload).encode("utf-8")
    return fetch_json(
        rpc_url,
        headers={"Content-Type": "application/json", "User-Agent": "TitrateProbe/1.0"},
        data=raw_req,
        timeout=20.0,
    )


def inspect_rpc_tx(res_payload: dict[str, Any], cg_tx_from: str) -> dict[str, Any]:
    res = res_payload.get("result") or {}
    meta = res.get("meta") or {}
    msg = ((res.get("transaction") or {}).get("message") or {})
    keys = msg.get("accountKeys") or []
    signers = [k.get("pubkey") for k in keys if isinstance(k, dict) and k.get("signer")]
    pubkeys = [k.get("pubkey") if isinstance(k, dict) else k for k in keys]
    jup_programs = [pk for pk in pubkeys if isinstance(pk, str) and pk.startswith("JUP")]
    fee_payer = signers[0] if signers else None
    return {
        "slot": res.get("slot"),
        "compute_units_consumed": meta.get("computeUnitsConsumed"),
        "fee_lamports": meta.get("fee"),
        "cg_tx_from_address": cg_tx_from,
        "rpc_fee_payer": fee_payer,
        "cg_equals_fee_payer": cg_tx_from == fee_payer,
        "cg_in_signers": cg_tx_from in signers,
        "jupiter_program_ids": jup_programs,
        "jupiter_routed": bool(jup_programs),
    }


def main() -> int:
    PROBE_DIR.mkdir(parents=True, exist_ok=True)
    env = load_dotenv(ENV_PATH)
    api_key = os.environ.get("COINGECKO_API_KEY") or env.get("COINGECKO_API_KEY", "")
    cg_base = (os.environ.get("COINGECKO_BASE_URL") or env.get("COINGECKO_BASE_URL") or "https://pro-api.coingecko.com/api/v3").rstrip("/")
    rpc_url = os.environ.get("SOLANA_RPC_URL") or env.get("SOLANA_RPC_URL") or "https://api.mainnet-beta.solana.com"

    if not api_key or "your_coingecko" in api_key:
        print("ERROR: COINGECKO_API_KEY missing in .env / environment.")
        return 2

    cg_headers = {
        "x-cg-pro-api-key": api_key,
        "Accept": "application/json",
        "User-Agent": "TitrateProbe/1.0",
    }

    receipts: list[dict[str, Any]] = []

    def cg_probe(probe_id: str, path: str, extra: dict[str, Any] | None = None) -> tuple[int, Any, dict[str, Any]]:
        url = f"{cg_base}{path}"
        st, ms, raw, parsed = fetch_json(url, headers=cg_headers, timeout=20.0)
        rec = save_receipt(
            probe_id=probe_id,
            source="coingecko",
            endpoint=path.split("?", 1)[0],
            url=url,
            status=st,
            latency_ms=ms,
            raw=raw,
            parsed=parsed,
            secret=api_key,
            extra=extra,
        )
        receipts.append(rec)
        print(f"[{probe_id}] HTTP {st} ({ms:.0f} ms) | {json.dumps(rec['schema_summary'])}")
        return st, parsed, rec

    # 1-4: Megafilter cohorts & DEX filter tests
    _, mf_vol, _ = cg_probe(
        "01_megafilter_h24_vol",
        "/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&fdv_usd_max=50000000&h24_volume_usd_min=100000&page=1",
    )
    _, mf_tx, _ = cg_probe(
        "02_megafilter_tx_count",
        "/onchain/pools/megafilter?networks=solana&sort=h24_tx_count_desc&page=1",
    )
    _, mf_met, _ = cg_probe(
        "03_megafilter_meteora",
        "/onchain/pools/megafilter?networks=solana&dexes=meteora,meteora-damm-v2&sort=h24_volume_usd_desc&page=1",
    )
    _, mf_ray, _ = cg_probe(
        "04_megafilter_raydium_orca",
        "/onchain/pools/megafilter?networks=solana&dexes=raydium,raydium-clmm,orca&sort=h24_volume_usd_desc&page=1",
    )

    pools_vol = (mf_vol or {}).get("data") or []
    sample_pool_row = pools_vol[0] if pools_vol else {}
    sample_pool = (sample_pool_row.get("attributes") or {}).get("address", "")
    base_tok_id = (((sample_pool_row.get("relationships") or {}).get("base_token") or {}).get("data") or {}).get("id", "")
    base_mint = base_tok_id.split("_", 1)[1] if "_" in base_tok_id else base_tok_id

    if not sample_pool:
        print("ERROR: Could not extract sample pool address from megafilter.")
        return 1

    # 5-7: Pool details + trades default vs include_anomalous=true
    cg_probe("05_pool_details", f"/onchain/networks/solana/pools/{sample_pool}")
    _, tr_def, _ = cg_probe("06_pool_trades_default", f"/onchain/networks/solana/pools/{sample_pool}/trades")
    _, tr_ano, _ = cg_probe("07_pool_trades_anomalous", f"/onchain/networks/solana/pools/{sample_pool}/trades?include_anomalous=true")

    # 8: /trades/range — probe Unix integer timestamps first, fall back to ISO if 400
    now_ts = int(time.time())
    from_ts = now_ts - 3600
    st_rng, rng_parsed, _ = cg_probe(
        "08_pool_trades_range",
        f"/onchain/networks/solana/pools/{sample_pool}/trades/range?from={from_ts}&to={now_ts}",
        extra={"param_format": "unix_epoch_seconds"},
    )
    if st_rng != 200:
        from_iso = dt.datetime.fromtimestamp(from_ts, tz=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_iso = dt.datetime.fromtimestamp(now_ts, tz=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        cg_probe(
            "08b_pool_trades_range_iso",
            f"/onchain/networks/solana/pools/{sample_pool}/trades/range?from={from_iso}&to={to_iso}",
            extra={"param_format": "iso8601_utc"},
        )

    # 9-10: Base token risk & concentration
    if base_mint:
        cg_probe("09_token_info", f"/onchain/networks/solana/tokens/{base_mint}/info")
        cg_probe("10_token_top_holders", f"/onchain/networks/solana/tokens/{base_mint}/top_holders")

    # 11: Solana RPC signer checks across PumpSwap AND Raydium/Orca/Meteora (searching for a Jupiter route)
    rpc_checks: list[dict[str, Any]] = []
    candidate_pools: list[tuple[str, str]] = []
    # Add sample PumpSwap pool trade
    candidate_pools.append(("pumpswap_sample", sample_pool))
    for alt_src in (mf_ray, mf_met):
        for r in ((alt_src or {}).get("data") or [])[:3]:
            addr = (r.get("attributes") or {}).get("address")
            did = (((r.get("relationships") or {}).get("dex") or {}).get("data") or {}).get("id", "alt")
            if addr:
                candidate_pools.append((did, addr))

    pumpswap_checked = False
    alt_checked = False
    jup_found = False

    for label, p_addr in candidate_pools:
        url = f"{cg_base}/onchain/networks/solana/pools/{p_addr}/trades?include_anomalous=true"
        st, _, _, parsed = fetch_json(url, headers=cg_headers, timeout=15.0)
        if st != 200:
            continue
        trades = (parsed or {}).get("data") or []
        max_inspect = 2 if label == "pumpswap_sample" else 6
        for t in trades[:max_inspect]:
            attr = t.get("attributes") or {}
            sig = attr.get("tx_hash")
            cg_from = attr.get("tx_from_address")
            if not sig or not cg_from:
                continue
            rst, rms, rraw, rparsed = rpc_get_tx(rpc_url, sig)
            if rst != 200 or not rparsed.get("result"):
                continue
            info = inspect_rpc_tx(rparsed, cg_from)
            info["pool_label"] = label
            info["pool_address"] = p_addr
            info["tx_hash"] = sig
            rpc_checks.append(info)
            if label == "pumpswap_sample":
                pumpswap_checked = True
            else:
                alt_checked = True
            if info["jupiter_routed"]:
                jup_found = True
            if pumpswap_checked and alt_checked and jup_found:
                break
        if pumpswap_checked and alt_checked and jup_found:
            break

    rpc_receipt = {
        "id": "11_solana_rpc_signer_check",
        "source": "solana_rpc",
        "endpoint": "getTransaction",
        "http_status": 200 if rpc_checks else 500,
        "latency_ms": 0.0,
        "sha256": hashlib.sha256(json.dumps(rpc_checks, sort_keys=True).encode("utf-8")).hexdigest(),
        "sanitized_curl": canonical_curl(rpc_url, method="POST", rpc_body='{"jsonrpc":"2.0","id":1,"method":"getTransaction","params":["<TX_HASH>",{"encoding":"jsonParsed","maxSupportedTransactionVersion":0}]}'),
        "schema_summary": {
            "checked_txs": len(rpc_checks),
            "all_matched_fee_payer": all(x["cg_equals_fee_payer"] for x in rpc_checks) if rpc_checks else False,
            "jupiter_routed_verified": sum(1 for x in rpc_checks if x["jupiter_routed"]),
            "results": rpc_checks,
        },
        "captured_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    receipts.append(rpc_receipt)
    (PROBE_DIR / "11_solana_rpc_signer_check.json").write_text(
        json.dumps({"receipt": rpc_receipt, "checks": rpc_checks}, indent=2),
        encoding="utf-8",
    )
    print(f"[11_solana_rpc_signer_check] checked={len(rpc_checks)} all_fee_payer={rpc_receipt['schema_summary']['all_matched_fee_payer']} jup_found={jup_found}")

    manifest = {
        "project": "Titrate",
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "attribution": "Data by CoinGecko API",
        "sample_pool": sample_pool,
        "sample_base_mint": base_mint,
        "receipt_count": len(receipts),
        "receipts": receipts,
    }
    (PROBE_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"PROBE_COMPLETE total_receipts={len(receipts)} manifest={PROBE_DIR / 'manifest.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
