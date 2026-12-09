# Titrate — Solana Long-Tail Volume Authenticity Census (Report)

> **Data signal, not verdict.** Titrate measures structural trader concentration, two-way wallet churn, and CoinGecko `is_anomalous` artifact flags inside sampled swap windows. It never alleges trader intent or criminal wash trading.

## 1. Executive Finding

Across **65 stratified long-tail Solana pools** reporting **$450,135,777.63 ($450.1M)** in 24-hour volume (`17,514` sampled swaps, `$33,033,896.75` sampled volume):

- **86.37% of sampled long-tail Solana USD volume ($28,530,735.40 of $33,033,896.75) is non-organic flow** (two-way wallet churn or CoinGecko anomaly-flagged trades).
- Applying pool-level sampled net-directional fractions scales reported 24h volume down from **$450.1M raw** to **$61,781,805.47 ($61.8M) estimated net-directional volume**.
- CoinGecko's `is_anomalous` flag alone catches **1.79% of sampled trades** (`314 / 17,514`, nearly `0.0%` of total USD volume across most pools except outliers like `AU79 / SOL` at `95.67%` flagged swaps).
- Adding **Titrate's concentration and two-way churn layer** reveals why `is_anomalous` misses most structural recycling: **36.9% of audited pools (`24 / 65`) had <= 35 unique signers** across a 300-swap window (median `58`), and **42 / 65 pools** registered as `HIGH-CHURN-RECYCLED`.
- Ranked by **non-organic VWAP share** (minimum `>= 3` scored pools), **pumpswap leads at 99.17%** (`24` pools) and **raydium-clmm follows at 99.14%** (`13` pools), while **orca is lowest at 7.76%** (`10` pools).

All numbers in this report were captured on **2026-12-09T03:13:48Z**, backed by **82 SHA-256 receipts** (`70` CoinGecko Pro + `12` Solana RPC) and an **RFC 8032 Ed25519 signature**, and are 100% row-level recomputable offline:

```bash
python verify_census.py snapshots/full/census.full.json
```

---

## 2. Empirical Quantile Calibration (65 Pools)

Rather than arbitrary heuristics, Titrate thresholds were calibrated against the measured quantiles across the 65-pool Solana cohort:

| Signal | Min | P25 | Median | P75 | P90 | Max |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `unique_wallets` (300-swap window) | 3.00 | 21.00 | **58.00** | 98.00 | 152.00 | 298.00 |
| `top5_wallet_share_pct` | 28.89% | 54.51% | **69.18%** | 92.90% | 100.00% | 100.00% |
| `recycled_volume_pct` (USD two-way churn) | 0.00% | 30.84% | **82.04%** | 99.55% | 99.72% | 99.99% |
| `anomalous_trade_pct` (`is_anomalous`) | 0.00% | 0.00% | **0.00%** | 0.33% | 0.33% | 95.67% |
| `turnover_24h` (`reserve_usd >= $100`) | 0.04x | 1.07x | **30.38x** | — | — | Guarded |

*Note on turnover guard:* Pools reporting `reserve_usd < $100` (`MIN_RESERVE_FOR_TURNOVER_USD = 100.0`) suppress `turnover_24h` (`null`) because dust-reserve pools (e.g., `$0.00` reserves on `QRL / SOL`) distort unbounded `volume / reserve` ratios.

### Resulting Data Signal Distribution (65 Scored Pools)

| Data Signal (Not Verdict) | Count | Rule Summary |
| :--- | ---: | :--- |
| `ORGANIC-BROAD` | **6** | `> 45` unique wallets, Top 5 `< 50%`, `< 75%` two-way churn |
| `CONCENTRATED-FLOW` | **16** | Top 5 `>= 50%` OR `<= 45` unique signers (directional flow) |
| `HIGH-CHURN-RECYCLED` | **42** | `>= 75%` two-way churn OR (`<= 35` wallets / `>= 60%` Top 5 with `>= 55%` churn) |
| `ANOMALY-POLLUTED` | **1** | CoinGecko `is_anomalous >= 10%` of swaps or sampled USD volume |
| `INCOMPLETE` | **0** | `< 20` sampled swaps or zero sampled USD volume |

---

## 3. DEX & Venue Leaderboard (Non-Organic VWAP Ranking)

Qualified venues require **`>= 3` scored pools** to prevent tiny-sample outliers from skewing rankings.

| Rank | Venue | Pools | Raw 24h Vol | Adjusted 24h Vol | Non-Organic VWAP | Med. Wallets | Avg Churn | CG Artifact % | Avg Score |
| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | `pumpswap` | 24 | $313,797,437 | $6,692,518 | **99.17%** | 49.5 | 70.19% | 4.18% | 39.5 |
| 2 | `raydium-clmm` | 13 | $41,077,504 | $9,023,409 | **99.14%** | 13.0 | 77.85% | 0.08% | 26.4 |
| 3 | `meteora-damm-v2` | 8 | $10,225,978 | $408,605 | **95.85%** | 58.0 | 96.02% | 0.00% | 27.2 |
| 4 | `meteora` | 8 | $44,080,889 | $19,558,750 | **62.26%** | 49.5 | 56.59% | 0.00% | 38.0 |
| 5 | `orca` | 10 | $34,376,507 | $21,825,018 | **7.76%** | 89.5 | 32.11% | 0.33% | 49.6 |
| — | `raydium` *(small sample)* | 1 | $2,299,256 | $1,099,504 | 52.18% | 30.0 | 52.18% | 0.00% | 35.3 |
| — | `pancakeswap-v3-solana` *(small sample)* | 1 | $4,278,208 | $3,174,002 | 25.81% | 113.0 | 25.81% | 0.00% | 60.9 |

---

## 4. Spotlight Examples (Same-Day Case Studies)

1. **`Poppy / SOL` (`pumpswap`, `3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf`) — `HIGH-CHURN-RECYCLED` (29.8/100)**  
   Reported `$17,845,460.31` 24h volume, but `11` unique signers accounted for all `300` sampled swaps (`99.46%` two-way USD churn, `90.40%` unweighted mean wallet churn, `$96,365.49` adjusted net flow). CoinGecko flagged only `1 / 300` swaps (`0.33%`).
2. **`AU79 / SOL` (`pumpswap`, `7cHQ9M2WHuWRkWL6T1XQgyikN7Y55fzgCE515j3U8Hq`) — `ANOMALY-POLLUTED`**  
   Reported `$193,869.32` 24h volume (`$9,557.76` adjusted) across `152` wallets, with `95.67%` of swaps flagged `is_anomalous` by CoinGecko (`95.07%` non-organic flow).
3. **`GRINDOOR / SOL` (`pumpswap`, `ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6`) — `ORGANIC-BROAD`**  
   Reported `$2,067,420.59` 24h volume (`$1,712,651.22` adjusted) across `295` unique signers in `300` swaps (`17.16%` non-organic flow, `1.40%` mean wallet churn, `0.00%` CG artifacts).

---

## 5. 12-Hour Capture-vs-Live Drift Recheck & Fixed-Window Comparability

To verify how fast long-tail pool participation decays or rotates, `recheck_drift.py` re-queried 6 representative pools ~12 hours after the census baseline (`2026-12-09T03:13:48Z` -> `2026-12-09T15:32:28Z`, `14` new SHA-256 receipts) and queried synchronized 60-minute windows via `/trades/range`:

| Pool | Venue | Capture Signal (`03:13Z`) | Live Signal (`15:32Z`) | Wallets Delta | Non-Organic % | Fixed 60m Window (`/trades/range`) |
| :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| `Poppy / SOL` | `pumpswap` | `HIGH-CHURN-RECYCLED` | `INCOMPLETE` | `11 -> 0` (-11) | `99.46% -> 0.0%` | 0 swaps (inactive after spike) |
| `AU79 / SOL` | `pumpswap` | `ANOMALY-POLLUTED` | `ANOMALY-POLLUTED` | `152 -> 151` (-1) | `95.07% -> 100.0%` | 4 swaps / 4 wallets |
| `GRINDOOR / SOL` | `pumpswap` | `ORGANIC-BROAD` | `ORGANIC-BROAD` | `295 -> 244` (-51) | `17.16% -> 20.46%` | 2 swaps / 2 wallets |
| `ANT / USDC` | `meteora` | `HIGH-CHURN-RECYCLED` | `HIGH-CHURN-RECYCLED` | `33 -> 31` (-2) | `63.0% -> 59.88%` | — |
| `ALM / USDC` | `raydium-clmm` | `HIGH-CHURN-RECYCLED` | `INCOMPLETE` | `5 -> 0` (-5) | `99.83% -> 0.0%` | — |
| `WETH / SOL` | `orca` | `HIGH-CHURN-RECYCLED` | `ORGANIC-BROAD` | `46 -> 72` (+26) | `82.04% -> 44.84%` | — |

---

## 6. Cryptographic & On-Chain Signer Verification

- **Solana RPC `getTransaction` Confirmation (`tx_from_address`):** Across 12 spot-checked swaps in the census snapshot, `7 / 7` RPC-confirmed transactions matched CoinGecko's `tx_from_address` strictly to transaction fee payer `accountKeys[0]` (`5` hit public RPC rate limits and recorded `rpc_unavailable` transparently). Phase 0 probing additionally confirmed `6 / 6` swaps matched end-user signers even behind DEX routers.
- **RFC 8032 Ed25519 Census Attestation:**  
  - Algorithm: Pure Python stdlib `Ed25519` (`engine/ed25519.py`), cross-verified in unit tests against Node.js `node:crypto`.  
  - Public Key (`snapshots/ui/census.json`): `985cf36aee242b978966dc8df33a806bdceee83241a204df3b69aab886d94be3`  
  - Signed Canonical Payload SHA-256: `f097e3dfbf52d3818a253278d6aa4b7ba86fee81abc06e2b6d886e69bd065158`

Data by CoinGecko API.
