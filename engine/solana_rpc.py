"""Solana Mainnet RPC verification client for signer & execution confirmation."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import socket
import time
import urllib.error
import urllib.request
from typing import Any

DEFAULT_SOLANA_RPC_URL = "https://api.mainnet-beta.solana.com"

# Canonical Jito tip accounts on Solana Mainnet
JITO_TIP_ACCOUNTS = {
    "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
    "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
    "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
    "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
    "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
    "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
    "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
    "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
}


def parse_rpc_transaction(
    rpc_payload: dict[str, Any],
    tx_hash: str,
    expected_tx_from: str,
) -> dict[str, Any]:
    """Extract fee-payer signer confirmation, slot, CU, and Jito/Jupiter hints."""
    result = rpc_payload.get("result") if isinstance(rpc_payload, dict) else None
    if not isinstance(result, dict):
        return {
            "tx_hash": tx_hash,
            "status": "rpc_unavailable",
            "expected_tx_from": expected_tx_from,
            "slot": None,
            "rpc_fee_payer": None,
            "cg_equals_fee_payer": None,
            "cg_in_signers": None,
            "fee_lamports": None,
            "compute_units_consumed": None,
            "jupiter_routed": False,
            "jito_tip_detected": False,
            "solscan_url": f"https://solscan.io/tx/{tx_hash}",
        }

    meta = result.get("meta") or {}
    msg = ((result.get("transaction") or {}).get("message") or {})
    keys = msg.get("accountKeys") or []
    signers = [k.get("pubkey") for k in keys if isinstance(k, dict) and k.get("signer")]
    pubkeys = [k.get("pubkey") if isinstance(k, dict) else k for k in keys]
    fee_payer = signers[0] if signers else (pubkeys[0] if pubkeys else None)
    jup_routed = any(isinstance(pk, str) and pk.startswith("JUP") for pk in pubkeys)
    jito_tip = any(isinstance(pk, str) and pk in JITO_TIP_ACCOUNTS for pk in pubkeys)

    return {
        "tx_hash": tx_hash,
        "status": "confirmed",
        "expected_tx_from": expected_tx_from,
        "slot": result.get("slot"),
        "rpc_fee_payer": fee_payer,
        "cg_equals_fee_payer": (expected_tx_from == fee_payer) if fee_payer else None,
        "cg_in_signers": (expected_tx_from in signers) if signers else None,
        "fee_lamports": meta.get("fee"),
        "compute_units_consumed": meta.get("computeUnitsConsumed"),
        "jupiter_routed": jup_routed,
        "jito_tip_detected": jito_tip,
        "solscan_url": f"https://solscan.io/tx/{tx_hash}",
    }


class SolanaRpcClient:
    """Minimal pure-stdlib Solana JSON-RPC client with receipt logging."""

    def __init__(self, rpc_url: str = DEFAULT_SOLANA_RPC_URL, timeout: float = 12.0) -> None:
        self.rpc_url = rpc_url.strip() or DEFAULT_SOLANA_RPC_URL
        self.timeout = timeout
        self.receipts: list[dict[str, Any]] = []
        self.raw_inputs: dict[str, str] = {}
        self._counter = 0

    def verify_swap_signer(self, tx_hash: str, expected_tx_from: str) -> tuple[dict[str, Any], str]:
        """Confirm signer identity & execution slot for a swap tx hash via getTransaction."""
        socket.setdefaulttimeout(self.timeout)
        body_obj = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "getTransaction",
            "params": [tx_hash, {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 0}],
        }
        req_bytes = json.dumps(body_obj).encode("utf-8")
        req = urllib.request.Request(
            self.rpc_url,
            data=req_bytes,
            headers={"Content-Type": "application/json", "User-Agent": "Titrate/1.0"},
        )
        t0 = time.perf_counter()
        status_code = 200
        raw = b"{}"
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                status_code = int(resp.status)
                raw = resp.read()
        except urllib.error.HTTPError as exc:
            status_code = int(exc.code)
            raw = exc.read()
        except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
            status_code = 599
            raw = json.dumps({"error": str(exc)}).encode("utf-8")

        ms = round((time.perf_counter() - t0) * 1000.0, 2)
        raw_text = raw.decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw_text)
        except Exception:
            parsed = {}

        self._counter += 1
        rid = f"rpc_{self._counter:04d}_getTransaction"
        receipt = {
            "id": rid,
            "source": "solana_rpc",
            "endpoint": "getTransaction",
            "http_status": status_code,
            "latency_ms": ms,
            "sha256": hashlib.sha256(raw_text.encode("utf-8")).hexdigest(),
            "sanitized_curl": (
                f'curl -sS -X POST -H "Content-Type: application/json" '
                f"--data '{json.dumps(body_obj, separators=(',', ':'))}' \"$SOLANA_RPC_URL\""
            ),
            "captured_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        self.receipts.append(receipt)
        self.raw_inputs[rid] = raw_text
        return parse_rpc_transaction(parsed, tx_hash, expected_tx_from), rid
