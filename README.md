# Titrate — Solana Long-Tail Volume Authenticity Census

> **Measure the true concentration of Solana's reported trading volume.**  
> Across **65 stratified long-tail Solana pools** (`$450.1M` reported 24h volume), **86.37% of sampled USD volume is non-organic flow** (estimated **$61.8M** net-directional). CoinGecko's `is_anomalous` catches **1.79% of swaps** (`314 / 17,514`) — Titrate adds wallet concentration and two-way churn signals underneath.

*(Data signal, not verdict. Titrate reports structural concentration and recycling metrics without alleging intent.)*

- **Live App:** https://titrate-lab.vercel.app
- **Judge Tour (no API keys):** https://titrate-lab.vercel.app/judge — 65 pools, 82 SHA-256 receipts, Ed25519 signature, 12h drift table, 1200×675 PNG/SVG cards, all offline
- **Demo Video:** https://youtu.be/J-T21i0yQw0
- **Attribution:** Data by CoinGecko API

**Sample scope:** 65 Solana pools via CoinGecko's latest 300-swap window per pool (captured Dec 9, 2026). Non-organic volume = two-way recycled USD volume plus CoinGecko `is_anomalous` USD volume across the 300-swap window (including `ANOMALY-POLLUTED` pools; volume-level math, not a verdict-label filter). Structural signals, not trader intent. See [LIMITATIONS.md](LIMITATIONS.md).

---

## Screenshots

| Census Headline & Signal Calibration | Concentration Map & DEX VWAP Leaderboard |
| :---: | :---: |
| ![Census Hero](docs/img/01-census-hero.png) | ![Scatter & Venues](docs/img/02-scatter-and-venues.png) |

| Pool Drawer & 1200×675 Media Card Export | 82 SHA-256 Receipts & Ed25519 Verifier |
| :---: | :---: |
| ![Pool Drawer & Card](docs/img/03-pool-drawer-and-card.png) | ![Receipts & Ed25519](docs/img/04-receipts-drawer.png) |

---

## What It Does & How Signals Work

Every pool audit examines up to **300 trades** from CoinGecko's on-chain trade endpoint and produces four deterministic signals plus one of five calibrated classifications (**"Data signal, not verdict"**):

| Data Signal (Not Verdict) | Count in Census | Calibration Rule |
| :--- | ---: | :--- |
| `ORGANIC-BROAD` | **6** | `> 45` unique wallets, Top-5 wallet share `< 50%`, `< 75%` two-way churn |
| `CONCENTRATED-FLOW` | **16** | Top-5 share `>= 50%` OR `<= 45` unique signers (directional imbalance) |
| `HIGH-CHURN-RECYCLED` | **42** | `>= 75%` two-way USD churn OR (`<= 35` wallets / `>= 60%` Top-5 with `>= 55%` churn) |
| `ANOMALY-POLLUTED` | **1** | CoinGecko `is_anomalous >= 10%` of swaps or sampled USD volume |
| `INCOMPLETE` | **0** | `< 20` sampled swaps or `$0` sampled USD volume |

### Core Signals
1. **`anomaly_share`**: Flagged USD volume & swap share from CoinGecko `is_anomalous`.
2. **`concentration`**: `unique_wallets` per 300-swap window, `top5_wallet_share_pct`, HHI, and effective trader count.
3. **`round_trip_churn`**: Both USD-weighted two-way recycled share (`recycled_volume_pct`) and unweighted wallet mean `1 - |buys - sells| / (buys + sells)` (`mean_wallet_churn_pct`).
4. **`turnover`**: `h24_volume_usd / reserve_usd` (explicitly guarded to `null` when `reserve_usd < $100` to avoid dust-pool distortions).

### Media Output
- **1200×675 Shareable Editorial Media Card (SVG + 2x Retina PNG)**: Export either the full **Census Summary Card** (headline finding + non-organic VWAP DEX leaderboard + Raw vs. Adjusted bars + Ed25519/SHA-256 stamp + `Data by CoinGecko API`) or any **Individual Pool Titration Card** directly in the browser without external image servers.

---

## How CoinGecko API Is Used

Titrate's Pro API key stays strictly server-side (`COINGECKO_API_KEY` env var — never bundled into `VITE_` frontend code):

1. **Cohort Discovery (`/api/v3/onchain/pools/megafilter`)**: Discovers 65 stratified long-tail Solana pools across `pumpswap`, `raydium-clmm`, `meteora-damm-v2`, `meteora`, `orca`, `raydium`, and `pancakeswap-v3-solana`.
2. **Swap & Anomaly Capture (`/api/v3/onchain/networks/solana/pools/{pool}/trades?include_anomalous=true`)**: Opts into CoinGecko's hidden `include_anomalous=true` stream to measure artifact flags alongside `tx_from_address` wallet grouping and USD trade volume.
3. **Token Risk & Discovery Metadata (`/api/v3/onchain/networks/solana/tokens/{mint}/info`, `/top_holders`, `/pools`)**: Fetches mint GT scores, holder concentration checks, freeze/mint authorities, and top pools for SPL token audits.
4. **Fixed-Range Drift Comparability (`/api/v3/onchain/networks/solana/pools/{pool}/trades/range`)**: Evaluates 60-minute synchronized windows alongside 12-hour capture-vs-live drift rechecks (`recheck_drift.py`).

## How Solana Is Used

1. **Signer Verification (`getTransaction` JSON-RPC)**: Spot-checks CoinGecko's `tx_from_address` directly against Solana Mainnet-Beta transaction `accountKeys[0]` (`7 / 7` RPC-confirmed checks verified `cg_equals_fee_payer == true` under router execution).
2. **SPL Mint & Pool Addressing**: Validates Base58 Solana pool and SPL token mint addresses for live server-side audits (`/api/titrate?address=...`).

---

## Quickstart & Offline Verification

### Prerequisites
- **Python 3.10+** (zero third-party pip packages required — backend uses Python stdlib only)
- **Node.js 20+** (frontend Vite/React build)
- CoinGecko API key (`COINGECKO_API_KEY`) for running live audits (optional for `/judge` tour and offline verification)

### Setup
```bash
cp .env.example .env
# Edit .env to add COINGECKO_API_KEY (keep private; .env is gitignored)

# 1. Verify all 82 SHA-256 receipts, row-by-row math, and Ed25519 signature offline
python verify_census.py snapshots/full/census.full.json

# 2. Run unit tests (titration signals, verifier, RFC 8032 Ed25519 vs Node crypto, API handler)
python -m unittest discover -s tests -v

# 3. Build frontend SPA
cd frontend && npm ci && npm run build

# 4. Run local full-stack dev (Terminal 1: API proxy; Terminal 2: Vite SPA)
python -m server.api --host 127.0.0.1 --port 8000
cd frontend && npm run dev
```

*(Optional)* Re-run census or 12h drift recheck with your own API key:
```bash
python run_census.py
python recheck_drift.py
```

---

## Documentation

- [REPORT.md](REPORT.md) — Executive findings, empirical quantile calibration, DEX VWAP leaderboard, and 12h drift table
- [LIMITATIONS.md](LIMITATIONS.md) — Explicit scope boundaries (`anomalous != wash`, 300-swap window vs 24h population, dust-reserve guard)
- [FEEDBACK.md](FEEDBACK.md) — CoinGecko API DX notes with runnable `curl` repros & constructive feature requests

---

<details>
<summary>Code Map, Claim-to-Code Proof & Settings</summary>

### Code Map
- [`api/`](api/index.py) — Vercel Python serverless entrypoint routing `/api/health`, `/api/census`, `/api/titrate`, and `/api/receipts`
- [`engine/`](engine/titration.py) — Deterministic signal scorer (`titration.py`), CoinGecko client (`coingecko.py`), RFC 8032 Ed25519 signer (`ed25519.py`), and Solana RPC signer verifier (`solana_rpc.py`)
- [`server/`](server/handlers.py) — Local Python stdlib HTTP proxy and static/API handlers (`api.py`, `handlers.py`)
- [`frontend/`](frontend/src/lib/cardExporter.ts) — React + Vite + Tailwind UI and in-browser `1200×675` SVG/PNG media card exporter
- [`snapshots/`](snapshots/full/census.full.json) — Committed 65-pool census bundle (`census.full.json`) and drift snapshots
- [`evidence/`](evidence/) — Captured CoinGecko responses, receipts, and Solana RPC signer checks
- [`tests/`](tests/) — Deterministic unit, verifier, Ed25519 cross-check, and server handler tests (`test_titration.py`, `test_verifier.py`, `test_server.py`)
- [`docs/`](docs/img/01-census-hero.png) — README screenshots (`docs/img/`)
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — Automated Python test, offline census verification, and frontend build CI

### Claim-to-Code Proof
| README Claim | Verified Implementation |
|---|---|
| 4 deterministic signals & 5 calibrated verdicts (`non_organic_volume_usd`) | [`engine/titration.py`](engine/titration.py) |
| Offline SHA-256 receipt + row-level recomputation verifier | [`verify_census.py`](verify_census.py) |
| Pure-stdlib RFC 8032 Ed25519 fixture signing | [`engine/ed25519.py`](engine/ed25519.py) |
| Server-side CoinGecko megafilter, `include_anomalous=true`, & token risk calls | [`engine/coingecko.py`](engine/coingecko.py) |
| 12-hour capture-vs-live drift recheck | [`recheck_drift.py`](recheck_drift.py) |
| Server-side serverless API proxy (no `VITE_` key exposure) | [`api/index.py`](api/index.py) |
| Browser `1200×675` SVG + 2× PNG media card export | [`frontend/src/lib/cardExporter.ts`](frontend/src/lib/cardExporter.ts) |
| Automated unit tests & CI pipeline | [`tests/`](tests/) · [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |

### Settings (Environment Variables)
| Variable | Requirement | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | Required for live audits | Server-side CoinGecko Pro/Analyst API key (optional for `/judge` & offline verification) |
| `COINGECKO_BASE_URL` | Optional | Overrides default CoinGecko API v3 base URL |
| `SOLANA_RPC_URL` | Optional | Overrides default Solana Mainnet-Beta JSON-RPC endpoint for `getTransaction` checks |

</details>

---

## License

MIT License — see [LICENSE](LICENSE).  
**Data by CoinGecko API.**
