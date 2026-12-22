// Run: node --test js/toast.test.mjs
// Toast contract: max 3 stacked, dismiss, auto-dismiss on an injectable clock,
// pause on hover/focus, errors are role=alert with Retry, text is inert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createToaster, refreshToast } from './toast.js';

// Minimal DOM: only what toast.js touches.
class El {
    constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {}; this.listeners = {}; this.dataset = {}; this.className = ''; this.textContent = ''; this.parentNode = null; this.type = ''; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    remove() { if (!this.parentNode) return; const p = this.parentNode; p.children = p.children.filter(c => c !== this); this.parentNode = null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
    fire(t) { (this.listeners[t] || []).forEach(fn => fn({ type: t, target: this })); }
    contains(o) { return o === this || this.children.some(c => c.contains(o)); }
    find(cls) { if (this.className.split(' ').includes(cls)) return this; for (const c of this.children) { const r = c.find(cls); if (r) return r; } return null; }
}
function fakeDoc() { const doc = { activeElement: null, createElement: t => new El(t, doc) }; return doc; }
function fakeClock() {
    let now = 0, id = 0; const timers = new Map();
    return {
        setTimeout(fn, ms) { timers.set(++id, { fn, at: now + ms }); return id; },
        clearTimeout(i) { timers.delete(i); },
        tick(ms) { now += ms; for (const [i, t] of [...timers]) if (t.at <= now) { timers.delete(i); t.fn(); } },
        pending: () => timers.size,
    };
}
const setup = (opts = {}) => { const doc = fakeDoc(); const host = new El('div', doc); const clock = fakeClock(); return { host, clock, doc, t: createToaster(host, { clock, ...opts }) }; };

test('show renders text via textContent; XSS payload stays inert', () => {
    const { host, t } = setup();
    const PAYLOAD = '<img src=x onerror=alert(1)>';
    t.show({ text: PAYLOAD });
    const el = host.children[0];
    assert.equal(el.find('toast-text').textContent, PAYLOAD);
    assert.equal(el.children.some(c => 'innerHTML' in c), false);
    assert.doesNotMatch(readFileSync(new URL('./toast.js', import.meta.url), 'utf8'), /innerHTML|insertAdjacentHTML/);
});

test('queue keeps at most 3, dropping the oldest', () => {
    const { host, t } = setup();
    ['a', 'b', 'c', 'd'].forEach(text => t.show({ text }));
    assert.equal(host.children.length, 3);
    assert.deepEqual(host.children.map(c => c.find('toast-text').textContent), ['b', 'c', 'd']);
});

test('dismiss button removes the toast and has a label', () => {
    const { host, t } = setup();
    t.show({ text: 'x' });
    const close = host.children[0].find('toast-close');
    assert.equal(close.tagName, 'BUTTON');
    assert.equal(close.type, 'button');
    assert.match(close.getAttribute('aria-label'), /dismiss/i);
    close.fire('click');
    assert.equal(host.children.length, 0);
});

test('auto-dismiss after ~4s on the injected clock', () => {
    const { host, clock, t } = setup();
    t.show({ text: 'x' });
    clock.tick(3999); assert.equal(host.children.length, 1);
    clock.tick(1); assert.equal(host.children.length, 0);
});

test('hover and focus pause the timer; leaving resumes it', () => {
    const { host, clock, doc, t } = setup();
    const el = t.show({ text: 'x' });
    el.fire('mouseenter'); clock.tick(10000);
    assert.equal(host.children.length, 1, 'hover paused');
    el.fire('focusin'); el.fire('mouseleave'); clock.tick(10000);
    assert.equal(host.children.length, 1, 'focus keeps it paused after hover ends');
    doc.activeElement = null; el.fire('focusout'); clock.tick(3999);
    assert.equal(host.children.length, 1);
    clock.tick(1); assert.equal(host.children.length, 0, 'resumed');
});

test('error toast is role=alert, sticky, and Retry runs then dismisses', () => {
    const { host, clock, t } = setup();
    let ran = 0;
    const el = t.show({ tone: 'error', text: 'boom', action: { label: 'Retry', onClick: () => ran++ } });
    assert.equal(el.getAttribute('role'), 'alert');
    assert.equal(el.dataset.tone, 'error');
    clock.tick(60000); assert.equal(host.children.length, 1, 'errors wait for the reader');
    const btn = el.find('toast-action');
    assert.equal(btn.textContent, 'Retry');
    btn.fire('click');
    assert.equal(ran, 1); assert.equal(host.children.length, 0);
});

test('non-error toast is role=status and clears its timer when dismissed early', () => {
    const { clock, t } = setup();
    const el = t.show({ tone: 'good', text: 'ok' });
    assert.equal(el.getAttribute('role'), 'status');
    t.dismiss(el);
    assert.equal(clock.pending(), 0);
});

test('refreshToast reports the real outcome, never "synced with API"', () => {
    const latest = new Date('2026-10-03T06:00:00Z');
    const ok = refreshToast({ changed: false, latest, ageHours: 2 }, []);
    assert.equal(ok.tone, 'good');
    assert.match(ok.text, /^Data reloaded · snapshot 03 Oct, 13:00 WIB/);
    assert.match(ok.text, /no new data/i);
    assert.doesNotMatch(ok.text, /sync(ed)? with/i);
    assert.match(refreshToast({ changed: true, latest, ageHours: 0.1 }, []).text, /new data since last check/i);
    assert.equal(refreshToast({ changed: false, latest: null, ageHours: null }, []).text, 'Reloaded latest snapshot');
    const bad = refreshToast({ changed: false, latest, ageHours: 2 }, ['war history', 'raid history']);
    assert.equal(bad.tone, 'error');
    assert.match(bad.text, /Reload failed.*war history, raid history/);
    assert.equal(bad.retry, true);
});

test('wiring: one live container, syncData feeds the toast from the real outcome', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const hosts = html.match(/<div id="toastHost"[^>]*>/g) || [];
    assert.equal(hosts.length, 1);
    assert.match(hosts[0], /role="status"/); assert.match(hosts[0], /aria-live="polite"/);
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    const sync = app.slice(app.indexOf('window.syncData = async'), app.indexOf('function emptyState('));
    assert.match(sync, /refreshToast\(await syncReport\(previous\), loadFailures\)/);
    assert.match(sync, /label: 'Retry', onClick: \(\) => window\.syncData\(\)/);
    const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
    const block = css.slice(css.indexOf('/* ===== P7-STATES ===== */'));
    assert.ok(block.length > 30, 'P7-STATES block missing');
    assert.match(block, /\.toast-close[^{]*\{[^}]*min-height: 44px/);
    assert.match(block, /prefers-reduced-motion[\s\S]*\.toast \{ animation: p7-fade/);
});
