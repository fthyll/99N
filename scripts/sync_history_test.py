"""Tests for D1 history snapshot shaping and idempotent sync."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import sync_history


class SyncHistoryTest(unittest.TestCase):
    def test_collects_original_shapes_and_splits_large_aggregates(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "data/clan_stats").mkdir(parents=True)
            (root / "data/player_stats").mkdir(parents=True)
            (root / "data/war_stats").mkdir(parents=True)
            (root / "data/raid_stats").mkdir(parents=True)
            (root / "data/warlog_stats").mkdir(parents=True)
            (root / "data").mkdir(exist_ok=True)
            (root / "data/clan_stats/members_20261227.json").write_text(json.dumps({"memberList": [1]}))
            (root / "data/player_stats/players_20261227.json").write_text(json.dumps({"fetchedAt": "x", "players": {"#A": {"warStars": 1}}}))
            (root / "data/war_stats/war_20261217T120503.000Z.json").write_text(json.dumps({"state": "warEnded"}))
            (root / "data/raid_stats/raid_20261225T070000.000Z.json").write_text(json.dumps({"state": "ongoing"}))
            (root / "data/warlog_stats/warlog.json").write_text(json.dumps({"items": []}))
            (root / "data/player_profiles.json").write_text(json.dumps({"fetchedAt": "x", "players": {"#A": {"name": "A"}}}))
            (root / "data/player_trends.json").write_text(json.dumps({"fetchedAt": "x", "players": {"#A": [{"date": "x"}]}}))
            (root / "data/rankings.json").write_text(json.dumps({"fetchedAt": "x", "rankings": {}}))
            (root / "data/meta.json").write_text(json.dumps({"fetchedAt": "x"}))
            rows = sync_history.collect_rows(root)
        keys = {(r["dataset"], r["snapshot_key"]) for r in rows}
        self.assertIn(("clan", "members_20261227.json"), keys)
        self.assertIn(("war", "war_20261217T120503.000Z.json"), keys)
        self.assertIn(("raid", "raid_20261225T070000.000Z.json"), keys)
        self.assertIn(("player_profile", "profile:#A"), keys)
        self.assertIn(("player_trends", "trend:#A"), keys)
        self.assertNotIn(("player_profiles", "player_profiles.json"), keys)

    def test_upsert_verifies_the_exact_hash(self):
        calls = []

        def post(sql, params):
            calls.append((sql, params))
            if sql.startswith("SELECT payload_sha256"):
                return [{"payload_sha256": "abc"}]
            return []

        row = {"dataset": "war", "snapshot_key": "war_x.json", "order_key": "x",
               "fetched_at": "2026-12-28T00:00:00Z", "payload_json": "{\"x\":1}",
               "payload_sha256": "abc", "source_revision": "sha"}
        self.assertEqual(sync_history.sync_rows([row], post), 1)
        self.assertEqual(len(calls), 2)
        self.assertTrue(calls[0][0].startswith("INSERT INTO history_snapshots"))
        self.assertTrue(calls[1][0].startswith("SELECT payload_sha256"))

    def test_incremental_filter_skips_unchanged_hashes(self):
        rows = [
            {"dataset": "war", "snapshot_key": "w.json", "payload_sha256": "new"},
            {"dataset": "clan", "snapshot_key": "c.json", "payload_sha256": "same"},
        ]
        existing = {"clan:c.json": "same"}
        changed = sync_history.changed_rows(rows, existing)
        self.assertEqual([(r["dataset"], r["snapshot_key"]) for r in changed], [("war", "w.json")])


if __name__ == "__main__":
    unittest.main()
