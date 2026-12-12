import unittest

from engine.coingecko import sanitize_text
from engine.solana_rpc import parse_rpc_transaction
from engine.titration import build_venue_leaderboard, compute_headline_metrics, titrate_pool


def _make_pool_meta(addr: str, dex: str, h24_vol: float = 100000.0, reserve: float = 50000.0) -> dict:
    return {
        "data": {
            "id": f"solana_{addr}",
            "type": "pool",
            "attributes": {
                "address": addr,
                "name": "TOK / SOL",
                "volume_usd": {"h24": str(h24_vol)},
                "reserve_in_usd": str(reserve),
                "fdv_usd": "1000000",
            },
            "relationships": {
                "dex": {"data": {"id": dex, "type": "dex"}},
                "base_token": {"data": {"id": "solana_MintAAA", "type": "token"}},
            },
        }
    }


def _make_trades(rows: list[tuple[str, str, float, bool]]) -> dict:
    out = []
    for idx, (wallet, kind, vol, is_ano) in enumerate(rows):
        out.append(
            {
                "id": f"t_{idx}",
                "attributes": {
                    "tx_hash": f"sig_{idx}",
                    "tx_from_address": wallet,
                    "kind": kind,
                    "volume_in_usd": str(vol),
                    "is_anomalous": is_ano,
                    "block_timestamp": f"2026-12-09T01:00:{idx % 60:02d}Z",
                },
            }
        )
    return {"data": out}


class TitrationEngineTests(unittest.TestCase):
    def test_organic_broad_and_recycled_net_identity(self) -> None:
        rows = [(f"Wallet{i:03d}", "buy", 100.0, False) for i in range(50)]
        res = titrate_pool(_make_pool_meta("PoolBroad", "orca"), _make_trades(rows))
        self.assertEqual(res["verdict"], "ORGANIC-BROAD")
        self.assertEqual(res["unique_wallets"], 50)
        self.assertEqual(res["recycled_volume_pct"], 0.0)
        self.assertEqual(res["mean_wallet_churn_pct"], 0.0)
        self.assertEqual(res["non_organic_volume_pct"], 0.0)
        self.assertEqual(res["net_flow_pct"], 100.0)
        self.assertEqual(res["adjusted_h24_volume_usd"], 100000.0)
        self.assertAlmostEqual(res["effective_traders"], 50.0, places=2)
        self.assertGreaterEqual(res["authenticity_score"], 90.0)

    def test_high_churn_recycled_and_mean_churn_math(self) -> None:
        rows = []
        for i in range(24):
            w = "W_A" if i % 2 == 0 else "W_B"
            kind = "buy" if (i // 2) % 2 == 0 else "sell"
            rows.append((w, kind, 100.0, False))
        res = titrate_pool(_make_pool_meta("PoolChurn", "pumpswap"), _make_trades(rows))
        self.assertEqual(res["verdict"], "HIGH-CHURN-RECYCLED")
        self.assertEqual(res["unique_wallets"], 2)
        self.assertEqual(res["top5_wallet_share_pct"], 100.0)
        self.assertEqual(res["recycled_volume_pct"], 100.0)
        self.assertEqual(res["mean_wallet_churn_pct"], 100.0)
        self.assertEqual(res["adjusted_h24_volume_usd"], 0.0)

    def test_concentrated_flow_without_two_way_churn(self) -> None:
        rows = [(f"W_{i % 10}", "buy", 100.0, False) for i in range(30)]
        res = titrate_pool(_make_pool_meta("PoolFlow", "meteora"), _make_trades(rows))
        self.assertEqual(res["verdict"], "CONCENTRATED-FLOW")
        self.assertEqual(res["recycled_volume_pct"], 0.0)

    def test_multi_wallet_extreme_churn_classified_as_churn(self) -> None:
        rows = []
        for i in range(60):
            rows.append((f"MW_{i:03d}", "buy", 100.0, False))
            rows.append((f"MW_{i:03d}", "sell", 100.0, False))
        res = titrate_pool(_make_pool_meta("PoolMultiChurn", "pumpswap"), _make_trades(rows))
        self.assertEqual(res["verdict"], "HIGH-CHURN-RECYCLED")
        self.assertEqual(res["recycled_volume_pct"], 100.0)
        self.assertEqual(res["mean_wallet_churn_pct"], 100.0)

    def test_anomaly_polluted_takes_precedence_and_turnover_guard(self) -> None:
        rows = [(f"W_{i}", "buy", 10.0, i < 8) for i in range(25)]
        res = titrate_pool(_make_pool_meta("PoolAno", "pumpswap", h24_vol=50000.0, reserve=12.0), _make_trades(rows))
        self.assertEqual(res["verdict"], "ANOMALY-POLLUTED")
        self.assertGreaterEqual(res["anomalous_trade_pct"], 30.0)
        # reserve < $100 disables dust turnover division explosion
        self.assertIsNone(res["turnover_24h"])

    def test_incomplete_under_min_trades(self) -> None:
        rows = [(f"W_{i}", "buy", 50.0, False) for i in range(10)]
        res = titrate_pool(_make_pool_meta("PoolSmall", "raydium"), _make_trades(rows))
        self.assertEqual(res["verdict"], "INCOMPLETE")
        self.assertEqual(res["authenticity_score"], 0.0)

    def test_incomplete_zero_trades_has_zero_net_flow(self) -> None:
        res = titrate_pool(_make_pool_meta("PoolEmpty", "pumpswap"), {"data": []})
        self.assertEqual(res["verdict"], "INCOMPLETE")
        self.assertEqual(res["authenticity_score"], 0.0)
        self.assertEqual(res["net_flow_pct"], 0.0)
        self.assertEqual(res["top_wallets"], [])

    def test_venue_leaderboard_vwap_ranking_and_min_pool_floor(self) -> None:
        broad = titrate_pool(_make_pool_meta("P1", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(50)]))
        b2 = titrate_pool(_make_pool_meta("P2", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(48)]))
        b3 = titrate_pool(_make_pool_meta("P3", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(52)]))

        c1 = titrate_pool(_make_pool_meta("C1", "meteora"), _make_trades([(f"W{i%4}", "buy" if (i//4)%2==0 else "sell", 100.0, False) for i in range(24)]))
        c2 = titrate_pool(_make_pool_meta("C2", "meteora"), _make_trades([(f"W{i%4}", "buy" if (i//4)%2==0 else "sell", 100.0, False) for i in range(24)]))
        c3 = titrate_pool(_make_pool_meta("C3", "meteora"), _make_trades([(f"W{i%4}", "buy" if (i//4)%2==0 else "sell", 100.0, False) for i in range(24)]))

        small = titrate_pool(_make_pool_meta("S1", "rare_dex"), _make_trades([(f"W{i%2}", "buy" if i%2==0 else "sell", 100.0, False) for i in range(24)]))

        lb = build_venue_leaderboard([small, broad, b2, b3, c1, c2, c3], min_pools=3)
        # Highest non-organic VWAP qualified venue (meteora = 100%) first, then orca (0%), then <3 small_sample
        self.assertEqual([r["pool_dex"] for r in lb], ["meteora", "orca", "rare_dex"])
        self.assertFalse(lb[0]["small_sample"])
        self.assertTrue(lb[2]["small_sample"])

        hl = compute_headline_metrics([small, broad, b2, b3, c1, c2, c3], lb)
        self.assertEqual(hl["highest_non_organic_venue_vwap"], "meteora")
        self.assertEqual(hl["lowest_non_organic_venue_vwap"], "orca")

    def test_sanitize_and_rpc_parser(self) -> None:
        secret = "CG-TEST-DUMMY-KEY-123456"
        self.assertNotIn(secret, sanitize_text(f"https://x.test?key={secret}", secret))

        rpc_res = parse_rpc_transaction(
            {
                "result": {
                    "slot": 479165308,
                    "meta": {"fee": 10000, "computeUnitsConsumed": 93725},
                    "transaction": {
                        "message": {
                            "accountKeys": [
                                {"pubkey": "SignerWallet111", "signer": True},
                                {"pubkey": "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4", "signer": False},
                            ]
                        }
                    },
                }
            },
            "sig123",
            "SignerWallet111",
        )
        self.assertTrue(rpc_res["cg_equals_fee_payer"])
        self.assertTrue(rpc_res["jupiter_routed"])
        self.assertEqual(rpc_res["slot"], 479165308)


if __name__ == "__main__":
    unittest.main()
