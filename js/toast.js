/**
 * Toast notifications. Pure DOM: every string goes in via textContent, so a
 * snapshot value or error message can never become markup.
 *
 * Non-error toasts auto-dismiss after `duration` ms, paused while hovered or
 * focused. Error toasts (role=alert) stay until dismissed or retried, so the
 * Retry button is never pulled out from under the reader.
 * The clock is injectable so tests drive time without waiting.
 */
import { formatWIB } from './freshness.js';

const MAX = 3;

export function createToaster(host, { clock = globalThis, duration = 4000 } = {}) {
    const doc = host.ownerDocument;
    const timers = new Map();   // toast -> timer id

    function dismiss(el) {
        clock.clearTimeout(timers.get(el));
        timers.delete(el);
        el.remove();
    }

    function show({ text, tone = 'info', action = null }) {
        const isError = tone === 'error';
        const el = doc.createElement('div');
        el.className = 'toast';
        el.dataset.tone = tone;
        el.setAttribute('role', isError ? 'alert' : 'status');

        const msg = doc.createElement('p');
        msg.className = 'toast-text';
        msg.textContent = text;
        el.appendChild(msg);

        if (action) {
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.className = 'toast-action';
            btn.textContent = action.label;
            btn.addEventListener('click', () => { dismiss(el); action.onClick(); });
            el.appendChild(btn);
        }

        const close = doc.createElement('button');
        close.type = 'button';
        close.className = 'toast-close';
        close.setAttribute('aria-label', 'Dismiss notification');
        close.textContent = '×';
        close.addEventListener('click', () => dismiss(el));
        el.appendChild(close);

        if (!isError) {
            let hover = false, focus = false;
            const start = () => { timers.set(el, clock.setTimeout(() => dismiss(el), duration)); };
            const pause = () => { clock.clearTimeout(timers.get(el)); timers.delete(el); };
            const sync = () => { pause(); if (!hover && !focus && el.parentNode) start(); };
            el.addEventListener('mouseenter', () => { hover = true; sync(); });
            el.addEventListener('mouseleave', () => { hover = false; sync(); });
            el.addEventListener('focusin', () => { focus = true; sync(); });
            el.addEventListener('focusout', e => {
                const next = e.relatedTarget ?? doc.activeElement;
                focus = !!next && el.contains(next);
                sync();
            });
            start();
        }

        host.appendChild(el);
        while (host.children.length > MAX) dismiss(host.children[0]);
        return el;
    }

    return { show, dismiss };
}

/**
 * What a refresh actually did. syncData() only re-fetches the committed JSON,
 * so the success copy names the snapshot time, never an API sync.
 * @param {{changed:boolean, latest:Date|null}} outcome  from refreshOutcome()
 * @param {string[]} failed  labels of the data sets that failed to load
 */
export function refreshToast(outcome, failed = []) {
    if (failed.length) {
        return { tone: 'error', retry: true, text: `Reload failed — could not load ${failed.join(', ')}.` };
    }
    if (!outcome?.latest) return { tone: 'good', text: 'Reloaded latest snapshot' };
    const tail = outcome.changed ? 'new data since last check' : 'no new data since last check';
    return { tone: 'good', text: `Data reloaded · snapshot ${formatWIB(outcome.latest)} · ${tail}` };
}
