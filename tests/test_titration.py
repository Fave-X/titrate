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
    def test_broad_organic_and_recycled_net_identity(self) -> None:
        # 50 distinct wallets making 1 buy each -> 0% recycled, low HHI, BROAD-ORGANIC
        rows = [(f"Wallet{i:03d}", "buy", 100.0, False) for i in range(50)]
        res = titrate_pool(_make_pool_meta("PoolBroad", "orca"), _make_trades(rows))
        self.assertEqual(res["verdict"], "BROAD-ORGANIC")
        self.assertEqual(res["unique_wallets"], 50)
        self.assertEqual(res["recycled_volume_pct"], 0.0)
        self.assertEqual(res["net_flow_pct"], 100.0)
        self.assertAlmostEqual(res["effective_traders"], 50.0, places=2)
        self.assertGreaterEqual(res["authenticity_score"], 90.0)

    def test_concentrated_churn_verdict_and_math(self) -> None:
        # 2 wallets buying and selling identical $100 clips 12 times each -> 100% recycled
        rows = []
        for i in range(24):
            w = "W_A" if i % 2 == 0 else "W_B"
            kind = "buy" if (i // 2) % 2 == 0 else "sell"
            rows.append((w, kind, 100.0, False))
        res = titrate_pool(_make_pool_meta("PoolChurn", "pumpswap"), _make_trades(rows))
        self.assertEqual(res["verdict"], "CONCENTRATED-CHURN")
        self.assertEqual(res["unique_wallets"], 2)
        self.assertEqual(res["top5_wallet_share_pct"], 100.0)
        self.assertEqual(res["recycled_volume_pct"], 100.0)
        self.assertEqual(res["net_flow_pct"], 0.0)

    def test_concentrated_flow_without_two_way_churn(self) -> None:
        # 10 wallets, buy-only -> 0% recycled, concentrated flow (not churn)
        rows = [(f"W_{i % 10}", "buy", 100.0, False) for i in range(30)]
        res = titrate_pool(_make_pool_meta("PoolFlow", "meteora"), _make_trades(rows))
        self.assertEqual(res["verdict"], "CONCENTRATED-FLOW")
        self.assertEqual(res["recycled_volume_pct"], 0.0)

    def test_multi_wallet_extreme_churn_classified_as_churn(self) -> None:
        # 60 wallets each doing equal $100 buy + $100 sell -> 100% recycled must never be BROAD-ORGANIC
        rows = []
        for i in range(60):
            rows.append((f"MW_{i:03d}", "buy", 100.0, False))
            rows.append((f"MW_{i:03d}", "sell", 100.0, False))
        res = titrate_pool(_make_pool_meta("PoolMultiChurn", "pumpswap"), _make_trades(rows))
        self.assertEqual(res["verdict"], "CONCENTRATED-CHURN")
        self.assertEqual(res["recycled_volume_pct"], 100.0)

    def test_artifact_polluted_takes_precedence(self) -> None:
        rows = [(f"W_{i}", "buy", 10.0, i < 8) for i in range(25)]  # 32% anomalous
        res = titrate_pool(_make_pool_meta("PoolAno", "pumpswap"), _make_trades(rows))
        self.assertEqual(res["verdict"], "ARTIFACT-POLLUTED")
        self.assertGreaterEqual(res["anomalous_trade_pct"], 30.0)

    def test_incomplete_under_min_trades(self) -> None:
        rows = [(f"W_{i}", "buy", 50.0, False) for i in range(10)]
        res = titrate_pool(_make_pool_meta("PoolSmall", "raydium"), _make_trades(rows))
        self.assertEqual(res["verdict"], "INCOMPLETE")
        self.assertEqual(res["authenticity_score"], 0.0)

    def test_venue_leaderboard_min_pool_floor_and_headline(self) -> None:
        broad = titrate_pool(_make_pool_meta("P1", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(50)]))
        small = titrate_pool(_make_pool_meta("P2", "rare_dex"), _make_trades([(f"W{i%2}", "buy" if i%4<2 else "sell", 100.0, False) for i in range(24)]))
        b2 = titrate_pool(_make_pool_meta("P3", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(48)]))
        b3 = titrate_pool(_make_pool_meta("P4", "orca"), _make_trades([(f"W{i}", "buy", 100.0, False) for i in range(52)]))

        lb = build_venue_leaderboard([small, broad, b2, b3], min_pools=3)
        # Qualified venue (orca) must rank ahead of small-sample rare_dex
        self.assertEqual(lb[0]["pool_dex"], "orca")
        self.assertFalse(lb[0]["small_sample"])
        self.assertTrue(lb[1]["small_sample"])

        hl = compute_headline_metrics([small, broad, b2, b3], lb)
        self.assertEqual(hl["most_concentrated_venue_by_score"], "orca")
        self.assertEqual(hl["broadest_venue_by_score"], "orca")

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
