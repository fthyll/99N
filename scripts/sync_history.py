#!/usr/bin/env python3
"""Sync committed JSON snapshots into the 99N D1 history archive.

The caller supplies CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID and
CLOUDFLARE_D1_WRITE_TOKEN. No credentials are written to disk or logged.
"""
import hashlib
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_PAYLOAD_BYTES = 1_900_000


def utc_now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def canonical(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True)


def row(dataset, key, order_key, payload, fetched_at=None, source_revision='local'):
    text = canonical(payload)
    size = len(text.encode('utf-8'))
    if size > MAX_PAYLOAD_BYTES:
        raise ValueError(f'{dataset}/{key} is {size} bytes; split it before syncing')
    return {
        'dataset': dataset, 'snapshot_key': key, 'order_key': order_key,
        'fetched_at': fetched_at or utc_now(), 'payload_json': text,
        'payload_sha256': hashlib.sha256(text.encode('utf-8')).hexdigest(),
        'source_revision': source_revision,
    }


def load(path):
    return json.loads(path.read_text())


def date_key(filename):
    return filename.rsplit('_', 1)[-1].removesuffix('.json')


def collect_rows(root=ROOT, source_revision=None):
    source_revision = source_revision or os.environ.get('GITHUB_SHA', 'local')
    rows = []
    for directory, dataset, prefix in [
        ('clan_stats', 'clan', 'members_'), ('player_stats', 'players', 'players_'),
        ('war_stats', 'war', 'war_'), ('raid_stats', 'raid', 'raid_'),
    ]:
        for path in sorted((root / 'data' / directory).glob('*.json')):
            payload = load(path)
            key = path.name
            rows.append(row(dataset, key, date_key(key), payload, source_revision=source_revision))
    fixed = [
        ('warlog', 'warlog.json', root / 'data/warlog_stats/warlog.json'),
        ('rankings', 'rankings.json', root / 'data/rankings.json'),
        ('meta', 'meta.json', root / 'data/meta.json'),
    ]
    for dataset, key, path in fixed:
        if path.exists(): rows.append(row(dataset, key, key, load(path), source_revision=source_revision))
    profiles = load(root / 'data/player_profiles.json') if (root / 'data/player_profiles.json').exists() else {}
    fetched = profiles.get('fetchedAt')
    for tag, payload in (profiles.get('players') or {}).items():
        rows.append(row('player_profile', f'profile:{tag}', tag, payload, fetched, source_revision))
    trends = load(root / 'data/player_trends.json') if (root / 'data/player_trends.json').exists() else {}
    fetched = trends.get('fetchedAt')
    for tag, payload in (trends.get('players') or {}).items():
        rows.append(row('player_trends', f'trend:{tag}', tag, payload, fetched, source_revision))
    return rows


def changed_rows(rows, existing):
    """Only write rows whose payload hash differs from D1."""
    return [r for r in rows if existing.get(f"{r['dataset']}:{r['snapshot_key']}") != r['payload_sha256']]


def sync_rows(rows, post):
    sql = ('INSERT INTO history_snapshots '
           '(dataset, snapshot_key, order_key, fetched_at, payload_json, payload_sha256, source_revision) '
           'VALUES (?, ?, ?, ?, ?, ?, ?) '
           'ON CONFLICT(dataset, snapshot_key) DO UPDATE SET '
           'order_key=excluded.order_key, fetched_at=excluded.fetched_at, payload_json=excluded.payload_json, '
           'payload_sha256=excluded.payload_sha256, source_revision=excluded.source_revision')
    verify = 'SELECT payload_sha256 FROM history_snapshots WHERE dataset = ? AND snapshot_key = ? LIMIT 1'
    for r in rows:
        params = [r[k] for k in ('dataset', 'snapshot_key', 'order_key', 'fetched_at', 'payload_json', 'payload_sha256', 'source_revision')]
        post(sql, params)
        got = post(verify, [r['dataset'], r['snapshot_key']])
        if not got or got[0].get('payload_sha256') != r['payload_sha256']:
            raise RuntimeError(f"D1 verification failed for {r['dataset']}/{r['snapshot_key']}")
    return len(rows)


def d1_post(sql, params, token, account, database):
    url = f'https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query'
    req = urllib.request.Request(url, data=json.dumps({'sql': sql, 'params': params}).encode(), method='POST', headers={
        'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as res:
        body = json.loads(res.read())
    if not body.get('success'):
        raise RuntimeError('D1 query failed')
    return body.get('result', [{}])[0].get('results', [])


def main():
    token = os.environ.get('CLOUDFLARE_D1_WRITE_TOKEN')
    account = os.environ.get('CLOUDFLARE_ACCOUNT_ID')
    database = os.environ.get('CLOUDFLARE_D1_DATABASE_ID')
    if not all((token, account, database)):
        raise SystemExit('CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID and CLOUDFLARE_D1_WRITE_TOKEN are required')
    existing_rows = d1_post(
        'SELECT dataset, snapshot_key, payload_sha256 FROM history_snapshots',
        [], token, account, database,
    )
    existing = {f"{r['dataset']}:{r['snapshot_key']}": r['payload_sha256'] for r in existing_rows}
    rows = changed_rows(collect_rows(), existing)
    n = sync_rows(rows, lambda sql, params: d1_post(sql, params, token, account, database)) if rows else 0
    print(f"Synced {n} history rows")


if __name__ == '__main__':
    main()
