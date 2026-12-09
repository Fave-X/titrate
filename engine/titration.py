"""Deterministic volume-authenticity titration engine for Solana DEX pools.

Measures four objective structural signals without inferring trader intent:
  1. CoinGecko artifact flag rate (is_anomalous via include_anomalous=true)
  2. Trader concentration (unique wallets per sample window, Top-N share, HHI)
  3. Two-way same-wallet churn (recycled vs. net directional flow)
  4. Liquidity turnover (24h volume / reserves) & Solana RPC signer checks
"""
from __future__ import annotations

import statistics
from collections import defaultdict
from typing import Any

MIN_TRADES_FOR_VERDICT = 20
MIN_VENUE_POOLS_FOR_RANKING = 3

VERDICT_STATES = (
    "BROAD-ORGANIC",
    "CONCENTRATED-FLOW",
    "CONCENTRATED-CHURN",
    "ARTIFACT-POLLUTED",
    "INCOMPLETE",
)

VERDICT_DISCLAIMER = (
    "BROAD-ORGANIC, CONCENTRATED-FLOW, CONCENTRATED-CHURN, ARTIFACT-POLLUTED, and "
    "INCOMPLETE are deterministic structural classifications computed by Titrate from "
    "CoinGecko API data — they measure concentration and two-way churn, not trader intent."
)


def _f(value: Any, default: float = 0.0) -> float:
    try:
        if value is None or value == "":
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _extract_pool_meta(pool_meta: dict[str, Any]) -> dict[str, Any]:
    """Normalize either a megafilter element or single-pool data object."""
    node = pool_meta.get("data") if isinstance(pool_meta.get("data"), dict) else pool_meta
    attrs = node.get("attributes") or {}
    rels = node.get("relationships") or {}
    dex_id = ((rels.get("dex") or {}).get("data") or {}).get("id") or "unknown"
    base_id = ((rels.get("base_token") or {}).get("data") or {}).get("id") or ""
    base_mint = base_id.split("_", 1)[1] if "_" in base_id else base_id
    vol_obj = attrs.get("volume_usd") or {}
    h24_vol = _f(vol_obj.get("h24"))
    reserve = _f(attrs.get("reserve_in_usd"))
    fdv = _f(attrs.get("fdv_usd"), default=0.0) if attrs.get("fdv_usd") is not None else None
    raw_name = str(attrs.get("name") or attrs.get("pool_name") or "UNKNOWN").strip()
    base_symbol = raw_name.split("/")[0].strip() if "/" in raw_name else raw_name[:12]

    return {
        "pool_address": str(attrs.get("address") or ""),
        "pool_name": raw_name,
        "pool_dex": str(dex_id),
        "base_mint": base_mint,
        "base_symbol": base_symbol,
        "h24_volume_usd": round(h24_vol, 2),
        "reserve_usd": round(reserve, 2),
        "fdv_usd": round(fdv, 2) if fdv is not None else None,
        "turnover_24h": round(h24_vol / reserve, 2) if reserve > 0 else None,
        "pool_created_at": attrs.get("pool_created_at"),
    }


def _classify_pool(
    *,
    sampled_trades: int,
    sampled_volume_usd: float,
    anomalous_trade_pct: float,
    anomalous_volume_pct: float,
    unique_wallets: int,
    top5_wallet_share_pct: float,
    recycled_volume_pct: float,
) -> tuple[str, str]:
    """Deterministic classification precedence over verified pool sample metrics."""
    if sampled_trades < MIN_TRADES_FOR_VERDICT or sampled_volume_usd <= 0:
        return (
            "INCOMPLETE",
            f"Only {sampled_trades} sampled swaps (${sampled_volume_usd:.2f}) — minimum {MIN_TRADES_FOR_VERDICT} required.",
        )
    if anomalous_trade_pct >= 10.0 or anomalous_volume_pct >= 10.0:
        return (
            "ARTIFACT-POLLUTED",
            f"CoinGecko is_anomalous flagged {anomalous_trade_pct:.1f}% of swaps (${anomalous_volume_pct:.1f}% of volume).",
        )
    if recycled_volume_pct >= 75.0:
        return (
            "CONCENTRATED-CHURN",
            f"Extreme two-way churn ({recycled_volume_pct:.1f}% of volume recycled symmetrically across {unique_wallets} wallets).",
        )
    if (unique_wallets <= 35 or top5_wallet_share_pct >= 60.0) and recycled_volume_pct >= 55.0:
        return (
            "CONCENTRATED-CHURN",
            f"{unique_wallets} wallets in {sampled_trades} swaps (Top 5 hold {top5_wallet_share_pct:.1f}%), with {recycled_volume_pct:.1f}% two-way recycled volume.",
        )
    if top5_wallet_share_pct >= 50.0 or unique_wallets <= 45:
        return (
            "CONCENTRATED-FLOW",
            f"Flow is concentrated across {unique_wallets} wallets (Top 5 account for {top5_wallet_share_pct:.1f}% of volume).",
        )
    return (
        "BROAD-ORGANIC",
        f"Broadly distributed across {unique_wallets} wallets (Top 5 share {top5_wallet_share_pct:.1f}%, {recycled_volume_pct:.1f}% two-way churn).",
    )


def titrate_pool(
    pool_meta: dict[str, Any],
    trades_payload: dict[str, Any],
    *,
    token_info: dict[str, Any] | None = None,
    top_holders: dict[str, Any] | None = None,
    rpc_checks: list[dict[str, Any]] | None = None,
    receipt_ids: list[str] | None = None,
) -> dict[str, Any]:
    """Compute all 4 objective volume-authenticity signals and deterministic verdict."""
    meta = _extract_pool_meta(pool_meta)
    trades = (trades_payload or {}).get("data") or []

    sampled_trades = len(trades)
    timestamps = [
        str((t.get("attributes") or {}).get("block_timestamp") or "")
        for t in trades
        if (t.get("attributes") or {}).get("block_timestamp")
    ]
    window_start = min(timestamps) if timestamps else None
    window_end = max(timestamps) if timestamps else None

    wallet_stats: dict[str, dict[str, float]] = defaultdict(
        lambda: {"count": 0.0, "vol": 0.0, "buy": 0.0, "sell": 0.0, "ano_vol": 0.0}
    )
    clean_wallets: set[str] = set()
    anomalous_count = 0
    anomalous_vol = 0.0
    total_vol = 0.0

    for row in trades:
        attr = row.get("attributes") or {}
        vol = max(0.0, _f(attr.get("volume_in_usd")))
        kind = str(attr.get("kind") or "").lower()
        wallet = str(attr.get("tx_from_address") or "").strip() or "unknown"
        is_ano = bool(attr.get("is_anomalous"))

        total_vol += vol
        if is_ano:
            anomalous_count += 1
            anomalous_vol += vol
        else:
            clean_wallets.add(wallet)

        st = wallet_stats[wallet]
        st["count"] += 1.0
        st["vol"] += vol
        if kind == "buy":
            st["buy"] += vol
        elif kind == "sell":
            st["sell"] += vol
        if is_ano:
            st["ano_vol"] += vol

    unique_wallets = len(wallet_stats)
    clean_unique_wallets = len(clean_wallets)
    anomalous_trade_pct = round(100.0 * anomalous_count / sampled_trades, 2) if sampled_trades > 0 else 0.0
    anomalous_volume_pct = round(100.0 * anomalous_vol / total_vol, 2) if total_vol > 0 else 0.0
    swaps_per_wallet = round(sampled_trades / unique_wallets, 2) if unique_wallets > 0 else 0.0

    # Per-wallet volume ranking and two-way churn symmetry
    ranked_wallets = sorted(
        wallet_stats.items(),
        key=lambda kv: (-kv[1]["vol"], -kv[1]["count"], kv[0]),
    )
    recycled_total = 0.0
    two_way_wallets = 0
    hhi = 0.0
    top_wallets: list[dict[str, Any]] = []

    for idx, (w_addr, w_st) in enumerate(ranked_wallets):
        w_vol = w_st["vol"]
        recycled_w = 2.0 * min(w_st["buy"], w_st["sell"])
        recycled_total += recycled_w
        if w_st["buy"] > 0 and w_st["sell"] > 0:
            two_way_wallets += 1
        share = (w_vol / total_vol) if total_vol > 0 else 0.0
        hhi += share * share
        if idx < 5:
            top_wallets.append(
                {
                    "wallet": w_addr,
                    "trade_count": int(w_st["count"]),
                    "volume_usd": round(w_vol, 2),
                    "buy_usd": round(w_st["buy"], 2),
                    "sell_usd": round(w_st["sell"], 2),
                    "recycled_usd": round(recycled_w, 2),
                    "share_pct": round(100.0 * share, 2),
                }
            )

    def _top_n_share(n: int) -> float:
        if total_vol <= 0:
            return 0.0
        return round(100.0 * sum(kv[1]["vol"] for kv in ranked_wallets[:n]) / total_vol, 2)

    top1_share = _top_n_share(1)
    top3_share = _top_n_share(3)
    top5_share = _top_n_share(5)
    effective_traders = round(1.0 / hhi, 2) if hhi > 0 else 0.0

    recycled_pct = round(min(100.0, 100.0 * recycled_total / total_vol), 2) if total_vol > 0 else 0.0
    net_flow_pct = round(max(0.0, 100.0 - recycled_pct), 2)

    if sampled_trades < MIN_TRADES_FOR_VERDICT or total_vol <= 0:
        auth_score = 0.0
    else:
        breadth_pts = min(40.0, 40.0 * (effective_traders / 40.0))
        net_pts = 35.0 * (1.0 - recycled_pct / 100.0)
        clean_pts = 15.0 * (1.0 - min(100.0, anomalous_trade_pct) / 100.0)
        deconc_pts = 10.0 * max(0.0, 1.0 - top5_share / 100.0)
        auth_score = round(breadth_pts + net_pts + clean_pts + deconc_pts, 1)

    verdict, verdict_reason = _classify_pool(
        sampled_trades=sampled_trades,
        sampled_volume_usd=total_vol,
        anomalous_trade_pct=anomalous_trade_pct,
        anomalous_volume_pct=anomalous_volume_pct,
        unique_wallets=unique_wallets,
        top5_wallet_share_pct=top5_share,
        recycled_volume_pct=recycled_pct,
    )

    # Optional token risk & concentration metadata
    tok_attrs = ((token_info or {}).get("data") or {}).get("attributes") or {}
    holders_attrs = ((top_holders or {}).get("data") or {}).get("attributes") or {}
    holders_pct = ((tok_attrs.get("holders") or {}).get("distribution_percentage") or {}).get("top_10")
    if holders_pct is None and isinstance(holders_attrs.get("holders"), list):
        holders_pct = sum(_f(h.get("percentage")) for h in holders_attrs["holders"][:10])

    return {
        **meta,
        "sampled_trades": sampled_trades,
        "window_start_utc": window_start,
        "window_end_utc": window_end,
        "sampled_volume_usd": round(total_vol, 2),
        "anomalous_trade_count": anomalous_count,
        "anomalous_trade_pct": anomalous_trade_pct,
        "anomalous_volume_usd": round(anomalous_vol, 2),
        "anomalous_volume_pct": anomalous_volume_pct,
        "unique_wallets": unique_wallets,
        "clean_unique_wallets": clean_unique_wallets,
        "swaps_per_wallet": swaps_per_wallet,
        "top1_wallet_share_pct": top1_share,
        "top3_wallet_share_pct": top3_share,
        "top5_wallet_share_pct": top5_share,
        "hhi": round(hhi, 4),
        "effective_traders": effective_traders,
        "recycled_volume_usd": round(recycled_total, 2),
        "recycled_volume_pct": recycled_pct,
        "net_flow_pct": net_flow_pct,
        "two_way_wallet_count": two_way_wallets,
        "authenticity_score": auth_score,
        "verdict": verdict,
        "verdict_reason": verdict_reason,
        "top_wallets": top_wallets,
        "token_risk": {
            "mint_authority": tok_attrs.get("mint_authority"),
            "freeze_authority": tok_attrs.get("freeze_authority"),
            "gt_score": round(_f(tok_attrs.get("gt_score")), 1) if tok_attrs.get("gt_score") is not None else None,
            "top10_holder_pct": round(_f(holders_pct), 2) if holders_pct is not None else None,
        },
        "rpc_checks": rpc_checks or [],
        "receipt_ids": receipt_ids or [],
    }


def build_venue_leaderboard(
    pool_results: list[dict[str, Any]],
    *,
    min_pools: int = MIN_VENUE_POOLS_FOR_RANKING,
) -> list[dict[str, Any]]:
    """Aggregate pool titrations by DEX/launchpad with minimum sample-size floor."""
    by_dex: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for pool in pool_results:
        by_dex[str(pool.get("pool_dex") or "unknown")].append(pool)

    rows: list[dict[str, Any]] = []
    for dex, items in by_dex.items():
        scored = [p for p in items if p.get("verdict") != "INCOMPLETE"]
        pool_count = len(items)
        scored_count = len(scored)
        small_sample = scored_count < min_pools
        v_counts = {v: sum(1 for p in items if p.get("verdict") == v) for v in VERDICT_STATES}

        if scored:
            med_wallets = round(statistics.median(p["unique_wallets"] for p in scored), 1)
            avg_recycled = round(sum(p["recycled_volume_pct"] for p in scored) / scored_count, 2)
            avg_top5 = round(sum(p["top5_wallet_share_pct"] for p in scored) / scored_count, 2)
            avg_ano = round(sum(p["anomalous_trade_pct"] for p in scored) / scored_count, 2)
            avg_score = round(sum(p["authenticity_score"] for p in scored) / scored_count, 1)
            conc_count = sum(1 for p in scored if p["verdict"] in ("CONCENTRATED-CHURN", "CONCENTRATED-FLOW", "ARTIFACT-POLLUTED"))
            conc_pct = round(100.0 * conc_count / scored_count, 1)
        else:
            med_wallets = 0.0
            avg_recycled = 0.0
            avg_top5 = 0.0
            avg_ano = 0.0
            avg_score = 0.0
            conc_pct = 0.0

        rows.append(
            {
                "pool_dex": dex,
                "pool_count": pool_count,
                "scored_pools": scored_count,
                "small_sample": small_sample,
                "total_h24_volume_usd": round(sum(p["h24_volume_usd"] for p in items), 2),
                "total_sampled_volume_usd": round(sum(p["sampled_volume_usd"] for p in items), 2),
                "median_unique_wallets": med_wallets,
                "avg_recycled_pct": avg_recycled,
                "avg_top5_share_pct": avg_top5,
                "avg_anomalous_trade_pct": avg_ano,
                "avg_authenticity_score": avg_score,
                "concentrated_pool_pct": conc_pct,
                "verdict_counts": v_counts,
            }
        )

    # Qualified venues (>= min_pools) sorted lowest authenticity first (most concentrated on top)
    rows.sort(key=lambda r: (r["small_sample"], r["avg_authenticity_score"], -r["total_h24_volume_usd"], r["pool_dex"]))
    return rows


def compute_headline_metrics(
    pool_results: list[dict[str, Any]],
    venue_leaderboard: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute top-level population census headline findings."""
    scored = [p for p in pool_results if p.get("verdict") != "INCOMPLETE"]
    verdict_counts = {v: sum(1 for p in pool_results if p.get("verdict") == v) for v in VERDICT_STATES}

    total_h24 = round(sum(p["h24_volume_usd"] for p in pool_results), 2)
    total_sampled = round(sum(p["sampled_volume_usd"] for p in scored), 2)
    total_recycled = round(sum(p["recycled_volume_usd"] for p in scored), 2)
    total_trades = sum(p["sampled_trades"] for p in pool_results)
    total_ano_trades = sum(p["anomalous_trade_count"] for p in pool_results)
    total_ano_vol = round(sum(p["anomalous_volume_usd"] for p in scored), 2)

    pools_under_35 = sum(1 for p in scored if p["unique_wallets"] <= 35)
    qualified = [v for v in venue_leaderboard if not v["small_sample"] and v["scored_pools"] > 0]
    most_conc = min(qualified, key=lambda v: (v["avg_authenticity_score"], v["pool_dex"]))["pool_dex"] if qualified else None
    broadest = max(qualified, key=lambda v: (v["avg_authenticity_score"], v["pool_dex"]))["pool_dex"] if qualified else None

    return {
        "total_pools": len(pool_results),
        "scored_pools": len(scored),
        "incomplete_pools": verdict_counts["INCOMPLETE"],
        "total_sampled_trades": total_trades,
        "total_reported_h24_volume_usd": total_h24,
        "total_sampled_volume_usd": total_sampled,
        "total_recycled_volume_usd": total_recycled,
        "recycled_volume_share_pct": round(100.0 * total_recycled / total_sampled, 2) if total_sampled > 0 else 0.0,
        "total_anomalous_trades": total_ano_trades,
        "anomalous_trade_share_pct": round(100.0 * total_ano_trades / total_trades, 2) if total_trades > 0 else 0.0,
        "anomalous_volume_share_pct": round(100.0 * total_ano_vol / total_sampled, 2) if total_sampled > 0 else 0.0,
        "pools_under_35_wallets": pools_under_35,
        "pct_pools_under_35_wallets": round(100.0 * pools_under_35 / len(scored), 1) if scored else 0.0,
        "median_unique_wallets": round(statistics.median(p["unique_wallets"] for p in scored), 1) if scored else 0.0,
        "avg_authenticity_score": round(sum(p["authenticity_score"] for p in scored) / len(scored), 1) if scored else 0.0,
        "verdict_counts": verdict_counts,
        "most_concentrated_venue_by_score": most_conc,
        "broadest_venue_by_score": broadest,
    }
