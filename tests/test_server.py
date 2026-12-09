import os
import unittest
from unittest.mock import patch

from server.handlers import handle_census, handle_health, handle_titrate


class _FakeCg:
    def __init__(self, *, pool_is_mint: bool = False) -> None:
        self.pool_is_mint = pool_is_mint
        self.receipts = [
            {"id": "cg_0001_pool_details", "source": "coingecko", "endpoint": "/pool", "http_status": 200, "sha256": "abc"}
        ]

    def pool_details(self, addr: str, *, allow_404: bool = False):
        if self.pool_is_mint and addr == "MintAddr11111111111111111111111111111111111":
            return {"data": None}, "cg_0001_404"
        return {
            "data": {
                "attributes": {
                    "address": "PooLAddr11111111111111111111111111111111111",
                    "name": "TOK / SOL",
                    "volume_usd": {"h24": "200000"},
                    "reserve_in_usd": "40000",
                    "fdv_usd": "900000",
                },
                "relationships": {
                    "dex": {"data": {"id": "meteora"}},
                    "base_token": {"data": {"id": "solana_MintAddr11111111111111111111111111111111111"}},
                },
            }
        }, "cg_0001"

    def token_pools(self, mint: str, *, allow_404: bool = False):
        return {
            "data": [
                {
                    "attributes": {
                        "address": "PooLAddr11111111111111111111111111111111111",
                        "volume_usd": {"h24": "200000"},
                    }
                }
            ]
        }, "cg_tp"

    def pool_trades(self, pool_addr: str, *, include_anomalous: bool = True):
        return {
            "data": [
                {
                    "attributes": {
                        "tx_hash": "TxHash111",
                        "tx_from_address": f"W_{i}",
                        "kind": "buy",
                        "volume_in_usd": "100",
                        "is_anomalous": False,
                        "block_timestamp": "2026-12-09T01:00:00Z",
                    }
                }
                for i in range(46)
            ]
        }, "cg_tr"

    def token_info(self, mint: str, *, allow_404: bool = True):
        return {"data": {"attributes": {"gt_score": 65.0, "mint_authority": "no", "freeze_authority": "no"}}}, "cg_ti"

    def token_top_holders(self, mint: str, *, allow_404: bool = True):
        return {"data": {"attributes": {"holders": [{"percentage": "12.5"}]}}}, "cg_th"


class _FakeRpc:
    def __init__(self) -> None:
        self.receipts = [{"id": "rpc_0001_getTransaction", "source": "solana_rpc", "http_status": 200, "sha256": "def"}]

    def verify_swap_signer(self, tx_hash: str, expected: str):
        return {"tx_hash": tx_hash, "status": "confirmed", "cg_equals_fee_payer": True, "slot": 479200000}, "rpc_0001"


class ServerHandlersTests(unittest.TestCase):
    def test_health_and_invalid_address(self) -> None:
        st, body = handle_health()
        self.assertEqual(st, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["attribution"], "Data by CoinGecko API")

        st400, err = handle_titrate("not_valid_addr")
        self.assertEqual(st400, 400)
        self.assertIn("valid Solana", err["error"])

    def test_missing_key_returns_503(self) -> None:
        with patch("server.handlers._config", return_value=("", "https://pro-api.coingecko.com/api/v3", "https://api.mainnet-beta.solana.com")):
            st, body = handle_titrate("PooLAddr11111111111111111111111111111111111")
            self.assertEqual(st, 503)

    def test_mocked_pool_and_token_mint_resolution(self) -> None:
        with patch.dict(os.environ, {"COINGECKO_API_KEY": "CG-TEST-DUMMY-KEY"}):
            st1, body1 = handle_titrate(
                "PooLAddr11111111111111111111111111111111111",
                cg_client=_FakeCg(pool_is_mint=False),
                rpc_client=_FakeRpc(),
            )
            self.assertEqual(st1, 200)
            self.assertEqual(body1["resolved_via"], "pool")
            self.assertEqual(body1["pool"]["verdict"], "ORGANIC-BROAD")

            st2, body2 = handle_titrate(
                "MintAddr11111111111111111111111111111111111",
                cg_client=_FakeCg(pool_is_mint=True),
                rpc_client=_FakeRpc(),
            )
            self.assertEqual(st2, 200)
            self.assertEqual(body2["resolved_via"], "token_mint")


if __name__ == "__main__":
    unittest.main()
