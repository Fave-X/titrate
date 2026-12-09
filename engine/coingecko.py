"""Server-side CoinGecko Analyst API client with receipt logging and zero key leakage."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import pathlib
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3"


class CoinGeckoError(RuntimeError):
    """Raised when CoinGecko returns an unrecoverable HTTP or network error."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"CoinGecko HTTP {status}: {message}")
        self.status = status
        self.message = message


def load_dotenv(path: pathlib.Path) -> dict[str, str]:
    """Read key=value pairs from a .env file cleanly without third-party packages."""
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
    """Scrub raw or URL-encoded API secrets from strings before logging or saving."""
    if not secret:
        return text
    cleaned = text.replace(secret, "$COINGECKO_API_KEY")
    encoded = urllib.parse.quote(secret, safe="")
    if encoded and encoded != secret:
        cleaned = cleaned.replace(encoded, "$COINGECKO_API_KEY")
    return cleaned


def canonical_curl(url: str) -> str:
    """Return a sanitized curl command using $COINGECKO_API_KEY placeholder."""
    return f'curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" "{url}"'


class CoinGeckoClient:
    """Deterministic CoinGecko HTTP client recording SHA-256 receipts and raw payloads."""

    def __init__(
        self,
        api_key: str,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 15.0,
        max_retries: int = 3,
    ) -> None:
        self.api_key = api_key.strip()
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.max_retries = max_retries
        self.receipts: list[dict[str, Any]] = []
        self.raw_inputs: dict[str, str] = {}
        self._cache: dict[str, tuple[str, Any]] = {}
        self._counter = 0

    def _next_id(self, label: str) -> str:
        self._counter += 1
        return f"cg_{self._counter:04d}_{label}"

    def _request_once(self, url: str) -> tuple[int, float, bytes]:
        socket.setdefaulttimeout(self.timeout)
        req = urllib.request.Request(
            url,
            headers={
                "x-cg-pro-api-key": self.api_key,
                "Accept": "application/json",
                "User-Agent": "Titrate/1.0",
            },
        )
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
                ms = round((time.perf_counter() - t0) * 1000.0, 2)
                return int(resp.status), ms, raw
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return int(exc.code), ms, raw

    def get(
        self,
        path: str,
        *,
        label: str = "call",
        allow_404: bool = False,
    ) -> tuple[Any, str]:
        """Fetch an endpoint with deduplication, retry on 429/5xx, and receipt capture."""
        url = f"{self.base_url}{path}"
        if url in self._cache:
            cached_id, cached_payload = self._cache[url]
            return cached_payload, cached_id

        last_status = 0
        last_raw = b""
        last_ms = 0.0
        for attempt in range(self.max_retries):
            try:
                st, ms, raw = self._request_once(url)
                last_status, last_raw, last_ms = st, raw, ms
                if st == 200 or (allow_404 and st == 404):
                    break
                if st not in (429, 500, 502, 503, 504):
                    break
            except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
                last_status = 599
                last_raw = json.dumps({"error": sanitize_text(str(exc), self.api_key)}).encode("utf-8")
            if attempt + 1 < self.max_retries:
                time.sleep(0.8 * (attempt + 1))

        raw_text = last_raw.decode("utf-8", errors="replace")
        raw_text = sanitize_text(raw_text, self.api_key)
        sha = hashlib.sha256(raw_text.encode("utf-8")).hexdigest()
        rid = self._next_id(label)
        parsed = json.loads(raw_text) if raw_text.strip() else {}

        receipt = {
            "id": rid,
            "source": "coingecko",
            "endpoint": path.split("?", 1)[0],
            "http_status": last_status,
            "latency_ms": last_ms,
            "sha256": sha,
            "sanitized_curl": sanitize_text(canonical_curl(url), self.api_key),
            "captured_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        self.receipts.append(receipt)
        self.raw_inputs[rid] = raw_text

        if last_status == 200 or (allow_404 and last_status == 404):
            self._cache[url] = (rid, parsed)
            return parsed, rid

        raise CoinGeckoError(last_status, sanitize_text(raw_text[:240], self.api_key))

    def megafilter_pools(
        self,
        *,
        dexes: str | None = None,
        sort: str = "h24_volume_usd_desc",
        fdv_usd_max: float | None = None,
        h24_volume_usd_min: float | None = None,
        page: int = 1,
    ) -> tuple[Any, str]:
        """Query /onchain/pools/megafilter filtered to Solana."""
        params: dict[str, Any] = {"networks": "solana", "sort": sort, "page": page}
        if dexes:
            params["dexes"] = dexes
        if fdv_usd_max is not None:
            params["fdv_usd_max"] = int(fdv_usd_max)
        if h24_volume_usd_min is not None:
            params["h24_volume_usd_min"] = int(h24_volume_usd_min)
        qs = urllib.parse.urlencode(params)
        return self.get(f"/onchain/pools/megafilter?{qs}", label="megafilter")

    def pool_details(self, pool_address: str, *, allow_404: bool = False) -> tuple[Any, str]:
        """Fetch metadata and reserve/volume context for a single Solana pool."""
        return self.get(f"/onchain/networks/solana/pools/{pool_address}", label="pool_details", allow_404=allow_404)

    def pool_trades(self, pool_address: str, *, include_anomalous: bool = True) -> tuple[Any, str]:
        """Fetch up to 300 recent trades for a Solana pool."""
        suffix = "?include_anomalous=true" if include_anomalous else ""
        return self.get(f"/onchain/networks/solana/pools/{pool_address}/trades{suffix}", label="pool_trades")

    def pool_trades_range(
        self,
        pool_address: str,
        from_ts: int,
        to_ts: int,
        *,
        include_anomalous: bool = True,
    ) -> tuple[Any, str]:
        """Fetch swaps within a fixed Unix epoch window [from_ts, to_ts] for comparability."""
        params: dict[str, Any] = {"from": int(from_ts), "to": int(to_ts)}
        if include_anomalous:
            params["include_anomalous"] = "true"
        qs = urllib.parse.urlencode(params)
        return self.get(f"/onchain/networks/solana/pools/{pool_address}/trades/range?{qs}", label="trades_range")

    def token_info(self, mint: str, *, allow_404: bool = True) -> tuple[Any, str]:
        """Fetch SPL token metadata, authorities, GT score, and holder concentration."""
        return self.get(f"/onchain/networks/solana/tokens/{mint}/info", label="token_info", allow_404=allow_404)

    def token_top_holders(self, mint: str, *, allow_404: bool = True) -> tuple[Any, str]:
        """Fetch top-holder distribution for a Solana SPL token."""
        return self.get(f"/onchain/networks/solana/tokens/{mint}/top_holders", label="top_holders", allow_404=allow_404)

    def token_pools(self, mint: str, *, allow_404: bool = False) -> tuple[Any, str]:
        """Fetch top liquidity pools for a Solana token mint."""
        return self.get(f"/onchain/networks/solana/tokens/{mint}/pools?page=1", label="token_pools", allow_404=allow_404)
