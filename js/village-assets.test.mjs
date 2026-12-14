/**
 * Guards every vendored Fan Kit asset: the file exists, the stylesheet that
 * points at it uses a path relative to css/, and nothing hotlinks a remote
 * origin. A missing asset must degrade to text or a fallback layer, never a
 * broken <img> or an empty src.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'css/style.css'), 'utf8');

// url('../assets/...') from css/style.css resolves relative to css/
const refs = [...css.matchAll(/url\(['"]?(\.\.\/assets\/[^'")]+)['"]?\)/g)].map(m => m[1]);
const local = [...new Set(refs)];

test('the stylesheet references at least one vendored village asset', () => {
    assert.ok(local.length > 0, 'expected url(../assets/...) references');
});

for (const ref of local) {
    test(`vendored asset exists: ${ref}`, () => {
        const abs = resolve(join(root, 'css'), ref);
        assert.ok(existsSync(abs), `missing file: ${abs}`);
        assert.ok(statSync(abs).size > 0, `empty file: ${abs}`);
    });
}

test('no stylesheet rule hotlinks a third-party origin', () => {
    const remote = [...css.matchAll(/url\(['"]?(https?:\/\/[^'")]+)/g)].map(m => m[1]);
    assert.deepEqual(remote, [], `remote asset URLs are not allowed: ${remote.join(', ')}`);
});

test('every Fan Kit asset is documented', () => {
    const doc = readFileSync(join(root, 'assets/village/PROVENANCE.md'), 'utf8');
    const files = local
        .filter(r => r.includes('/village/'))
        .map(r => r.split('/').pop());
    for (const f of files) {
        assert.ok(doc.includes(f), `${f} is referenced but absent from PROVENANCE.md`);
    }
});
