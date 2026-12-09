# Titrate — Scope Boundaries & Numbered Limitations

Titrate is an empirical telemetry audit tool (**Data signal, not verdict**). Every figure published in the census, UI, and exported cards is subject to the boundaries below:

1. **CoinGecko `is_anomalous` Does Not Equal Wash Trading:**  
   CoinGecko's anomaly filter flags technical execution artifacts (zero-value transfers, irregular price impacts, and rounding edge cases). Pools can show `0.00%` `is_anomalous` while still exhibiting heavy wallet concentration, and high `is_anomalous` flags (e.g., `AU79 / SOL` at `95.67%` flagged swaps) can stem from unusual bonding-curve or fee-token mechanics rather than intentional manipulation.

2. **300-Swap Sample Window vs. 24-Hour Population:**  
   CoinGecko's `/onchain/networks/solana/pools/{pool}/trades` endpoint returns up to `300` most recent trades per call. All concentration (`unique_wallets`, `top5_wallet_share_pct`), `recycled_volume_pct`, and `mean_wallet_churn_pct` metrics apply to that captured 300-swap window (or `< 300` swaps if fewer existed in the retention window) — not all 24-hour trades on active high-frequency pools. Estimated `adjusted_h24_volume_usd` extrapolates the sampled net-directional ratio onto reported 24h volume as a conservative directional indicator, not an exact 24h ledger sum.

3. **Two-Way Churn Includes Legitimate Market Makers, Arbitrageurs & Split Execution:**  
   Round-trip wallet churn (`recycled_volume_pct` and unweighted `mean_wallet_churn_pct = 1 - |buys - sells| / (buys + sells)`) naturally rises whenever a wallet both buys and sells during the sample window. Active MEV/arbitrage searchers, delta-neutral market makers, and legitimate scalpers produce two-way churn without malicious intent.

4. **`tx_from_address` Reflects Transaction Fee Payer / Primary Signer:**  
   CoinGecko extracts `tx_from_address` from Solana transactions. Spot checks via Solana RPC `getTransaction` confirmed `7 / 7` confirmed swaps matched `accountKeys[0]` (`5 / 12` additional checks encountered public RPC rate limits and recorded `rpc_unavailable`). On custody/relayer platforms or smart-account abstractions where a third-party relayer pays gas, `tx_from_address` identifies the fee-paying key rather than an upstream app user.

5. **Turnover Guard for Dust / Zero-Reserve Pools (`MIN_RESERVE_FOR_TURNOVER_USD = $100`):**  
   Several `pumpswap` and `meteora-damm-v2` pools report `reserve_usd = 0.0` (or single-dollar dust balances) in CoinGecko metadata alongside tens of millions in 24h volume (e.g., `QRL / SOL`). Dividing `h24_volume_usd / reserve_usd` on `< $100` reserves produces undefined or `10^13x` artifacts, so Titrate explicitly suppresses `turnover_24h` (`null`) below `$100` reserve USD.

6. **Capture-Time Drift on Ephemeral Long-Tail Pools:**  
   Long-tail token participation changes rapidly hour-to-hour. As documented in `recheck_drift.py` (`03:13Z` vs. `15:32Z` capture-vs-live table), pools such as `Poppy / SOL` (`11 -> 0` wallets) and `ALM / USDC` (`5 -> 0` wallets) dropped to zero fresh trades inside a 12-hour window, while `WETH / SOL` shifted from `46 -> 72` wallets (`HIGH-CHURN-RECYCLED -> ORGANIC-BROAD`).

7. **Ed25519 Ephemeral Census Attestation Scope:**  
   `run_census.py` signs the canonical census digest (`algorithm`, `schema_version`, `generated_at`, `total_pools`, `scored_pools`, `headline_metrics`, `venue_leaderboard`, `receipt_hashes`, `pool_digests`) using an ephemeral per-run RFC 8032 Ed25519 seed (`os.urandom(32)` — the private seed is discarded in memory and never committed or persisted). Passing `verify_census.py` proves internal integrity between the saved raw receipts, recomputed metrics, and published signature rather than identity authority over third-party RPC nodes.

8. **Minimum Venue Sample Floor (`>= 3` Scored Pools):**  
   Venues with fewer than `3` scored pools (`raydium` with `1` pool, `pancakeswap-v3-solana` with `1` pool) are flagged `small_sample: true` and excluded from primary venue leaderboard rankings.
