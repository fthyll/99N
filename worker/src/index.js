import { handle } from './proxy.js';
import { captureLive } from './capture.js';

// Bump when a response contract changes. Cache entries stored under an older key
// (for example responses cached before Cache-Control headers existed) are then
// bypassed instead of being served until the Cache API entry expires.
const CACHE_VERSION = 'v2';

export default {
    async scheduled(event, env, ctx) {
        const stats = await captureLive(env);
        console.log('capture', JSON.stringify(stats));
        if (stats.errors.length) console.warn('capture errors', stats.errors.join('; '));
    },
    async fetch(request, env, ctx) {
        if (request.method !== 'GET' || new URL(request.url).pathname === '/api/history/updates') {
            return handle(request, env, fetch);
        }
        const cache = caches.default;
        const cacheUrl = new URL(request.url);
        const origin = request.headers.get('Origin');
        if (origin) cacheUrl.searchParams.set('__cors_origin', origin);
        cacheUrl.searchParams.set('__cache_v', CACHE_VERSION);
        const key = new Request(cacheUrl.toString(), { method: 'GET' });
        const hit = await cache.match(key);
        if (hit) return hit;
        const res = await handle(request, env, fetch);
        if (res.status === 200) ctx.waitUntil(cache.put(key, res.clone()));
        return res;
    },
};
