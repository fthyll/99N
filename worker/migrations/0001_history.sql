CREATE TABLE IF NOT EXISTS history_snapshots (
    dataset TEXT NOT NULL,
    snapshot_key TEXT NOT NULL,
    order_key TEXT NOT NULL,
    fetched_at TEXT,
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    payload_sha256 TEXT,
    source_revision TEXT,
    PRIMARY KEY (dataset, snapshot_key)
);

CREATE INDEX IF NOT EXISTS history_snapshots_order_idx
    ON history_snapshots (dataset, order_key);
