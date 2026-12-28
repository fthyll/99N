import { handle } from './proxy.js';
import { captureLive } from './capture.js';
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
        const key = new Request(cacheUrl.toString(), { method: 'GET' });
        const hit = await cache.match(key);
        if (hit) return hit;
        const res = await handle(request, env, fetch);
        if (res.status === 200) ctx.waitUntil(cache.put(key, res.clone()));
        return res;
    },
};
