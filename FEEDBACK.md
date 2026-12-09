# CoinGecko API Feedback & Reproducible Field Notes (`FEEDBACK.md`)

Using CoinGecko's On-Chain Pro API (`onchain/pools/megafilter`, `pools/{pool}/trades?include_anomalous=true`, `pools/{pool}/trades/range`, and `tokens/{mint}/info` + `top_holders`) at population scale (`65` Solana pools, `82` receipts) surfaced **one constructive feature request** and **three DX observations**, each paired with a runnable sanitized `curl` repro (`COINGECKO_API_KEY`).

---

## 1. Feature Request: Add Native `unique_traders` / Top-N Concentration Summary to Pool Endpoints

**Context:**  
CoinGecko's `include_anomalous=true` filter effectively catches technical execution artifacts (rounding dust, zero-value swaps, extreme impact prints — catching `95.67%` of swaps on `AU79 / SOL`). However, across our 65-pool Solana cohort, **42 / 65 pools had 0.0%–0.33% `is_anomalous` trades while still running 82%+ two-way wallet recycling and <= 35 unique signers per 300 trades** (e.g., `Poppy / SOL` had 11 wallets executing 300 swaps for `$17.8M` reported 24h volume with `0.33%` anomalous flags).

**Constructive Suggestion:**  
Exposing lightweight summary fields (`unique_signers_300`, `top5_volume_share`, or `recycled_share`) on `/onchain/networks/{network}/pools/{pool}` would let analytics builders distinguish concentrated bot recycling from organic retail breadth without issuing 300-row trade queries for every pool card.

**Runnable Repro (`Poppy / SOL` — 0.33% `is_anomalous`, 11 unique `tx_from_address` signers in 300 trades):**
```bash
curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf/trades?include_anomalous=true" \
  | jq '{total: (.data | length), anomalous: [.data[] | select(.attributes.is_anomalous == true)] | length, unique_traders: ([.data[].attributes.tx_from_address] | unique | length)}'
```
Observed output during census (`cg_0013_pool_trades`): `300` trades, `1` anomalous (`0.33%`), `11` unique `tx_from_address` wallets, `99.46%` two-way recycled USD volume.

---

## 2. DX Note: `reserve_in_usd = "0"` on High-Volume Long-Tail Pools

**Context:**  
In `megafilter` results, multiple pools report `reserve_in_usd: "0"` (or `< $100`) alongside `$15M–$41M` in `volume_usd.h24` (e.g., `QRL / SOL` on `pumpswap`). Naive `volume / reserve` turnover calculations explode unless guarded.

**Suggestion:**  
Document whether `reserve_in_usd = "0"` indicates stale/unindexed virtual bonding-curve reserves vs. drained liquidity, or include an explicit `reserve_status` flag alongside `reserve_in_usd`.

**Runnable Repro (`megafilter` Top Solana Pools):**
```bash
curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  "https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&page=1&fdv_usd_max=50000000&h24_volume_usd_min=50000" \
  | jq '.data[:3][] | {id: .attributes.address, name: .attributes.name, h24_vol: .attributes.volume_usd.h24, reserve_usd: .attributes.reserve_in_usd}'
```
Observed example (`cg_0001_megafilter`): `DFPjJ4pK5WHkMmBPKiovqrbTG1kg4yCc7sonrBnN9D3V` (`QRL / SOL`) returned `$41,647,717.07` `h24` volume with `reserve_usd = 0.0`.

---

## 3. DX Note: `include_anomalous` Parameter & `/trades/range` Window Parameters

**Context:**  
`/onchain/networks/{network}/pools/{pool}/trades/range` accepts `?from=<unix>&to=<unix>&include_anomalous=true` and returned `200 OK` on recent active windows (`cg_0008_trades_range`) and clean empty arrays on dormant windows (`Poppy / SOL` 60m drift check). Surfacing `?from=`/`?to=` bounds and `include_anomalous` parity prominently in quick-start examples helps builders implement fixed-timestamp comparisons faster.

**Runnable Repro (`GRINDOOR / SOL` 60-minute range query from verified receipt `cg_0008_trades_range`):**
```bash
TO_TS=$(date -u +%s)
FROM_TS=$((TO_TS - 3600))
curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6/trades/range?from=$FROM_TS&to=$TO_TS&include_anomalous=true" \
  | jq '{count: (.data | length)}'
```

---

## 4. DX Note: Token Info & Holder Endpoints Worked Reliably for Risk Enrichment

**Context:**  
`/onchain/networks/solana/tokens/{mint}/info` and `/top_holders` returned clean GT scores, mint/freeze authority metadata, and holder distribution alongside `include_anomalous=true` trade capture.

**Runnable Repro (`SOL` token info check):**
```bash
curl -sS -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/info" \
  | jq '{symbol: .data.attributes.symbol, name: .data.attributes.name, gt_score: .data.attributes.gt_score}'
```
