import { handle } from './proxy.js';
export default {
    async fetch(request, env, ctx) {
        if (request.method !== 'GET') return handle(request, env, fetch);
        const cache = caches.default;
        const key = new Request(new URL(request.url).toString(), { method: 'GET' });
        const hit = await cache.match(key);
        if (hit) return hit;
        const res = await handle(request, env, fetch);
        if (res.status === 200) ctx.waitUntil(cache.put(key, res.clone()));
        return res;
    },
};
