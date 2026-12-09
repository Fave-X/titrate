import hashlib
import json
import unittest

from engine.titration import build_venue_leaderboard, compute_headline_metrics, titrate_pool
from verify_census import verify_bundle


class OfflineVerifierTests(unittest.TestCase):
    def _build_valid_bundle(self) -> dict:
        meta_raw = json.dumps(
            {
                "data": [
                    {
                        "id": "solana_PoolX",
                        "type": "pool",
                        "attributes": {
                            "address": "PoolX",
                            "name": "X / SOL",
                            "volume_usd": {"h24": "50000"},
                            "reserve_in_usd": "25000",
                            "fdv_usd": "500000",
                        },
                        "relationships": {
                            "dex": {"data": {"id": "pumpswap"}},
                            "base_token": {"data": {"id": "solana_MintX"}},
                        },
                    }
                ]
            }
        )
        trades_raw = json.dumps(
            {
                "data": [
                    {
                        "id": f"t_{i}",
                        "attributes": {
                            "tx_hash": f"sig_{i}",
                            "tx_from_address": f"W_{i % 2}",
                            "kind": "buy" if i % 4 < 2 else "sell",
                            "volume_in_usd": "100",
                            "is_anomalous": False,
                            "block_timestamp": f"2026-12-09T02:00:{i % 60:02d}Z",
                        },
                    }
                    for i in range(24)
                ]
            }
        )
        receipts = [
            {
                "id": "cg_0001_megafilter",
                "source": "coingecko",
                "endpoint": "/onchain/pools/megafilter",
                "http_status": 200,
                "sha256": hashlib.sha256(meta_raw.encode("utf-8")).hexdigest(),
            },
            {
                "id": "cg_0002_pool_trades",
                "source": "coingecko",
                "endpoint": "/onchain/networks/solana/pools/PoolX/trades",
                "http_status": 200,
                "sha256": hashlib.sha256(trades_raw.encode("utf-8")).hexdigest(),
            },
        ]
        raw_inputs = {
            "cg_0001_megafilter": meta_raw,
            "cg_0002_pool_trades": trades_raw,
        }
        pool = titrate_pool(
            json.loads(meta_raw)["data"][0],
            json.loads(trades_raw),
            rpc_checks=[],
            receipt_ids=["cg_0001_megafilter", "cg_0002_pool_trades"],
        )
        pool["source_refs"] = {
            "pool_meta_receipt_id": "cg_0001_megafilter",
            "trades_receipt_id": "cg_0002_pool_trades",
            "rpc_checks": [],
        }
        lb = build_venue_leaderboard([pool])
        hl = compute_headline_metrics([pool], lb)
        return {
            "schema_version": "1.0.0",
            "pools": [pool],
            "venue_leaderboard": lb,
            "headline_metrics": hl,
            "receipts": receipts,
            "raw_inputs": raw_inputs,
        }

    def test_valid_bundle_passes(self) -> None:
        ok, errs, summary = verify_bundle(self._build_valid_bundle())
        self.assertTrue(ok, errs)
        self.assertEqual(summary["pools_verified"], 1)
        self.assertEqual(summary["sha256_matched"], 2)

    def test_tampering_verdict_or_raw_payload_fails(self) -> None:
        b1 = self._build_valid_bundle()
        b1["pools"][0]["verdict"] = "BROAD-ORGANIC"
        ok1, errs1, _ = verify_bundle(b1)
        self.assertFalse(ok1)
        self.assertTrue(any("mismatch" in e for e in errs1))

        b2 = self._build_valid_bundle()
        b2["raw_inputs"]["cg_0002_pool_trades"] += " "
        ok2, errs2, _ = verify_bundle(b2)
        self.assertFalse(ok2)
        self.assertTrue(any("SHA-256 mismatch" in e for e in errs2))


if __name__ == "__main__":
    unittest.main()
