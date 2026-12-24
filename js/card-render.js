// Card Studio renderer (P16). layout() is pure: card data + design tokens ->
// a flat list of draw ops at 1200x630. cardMarkup() turns the ops into the
// HTML preview, paintCard() into a Canvas 2D bitmap, so preview and PNG can
// only differ by font rasterisation, never by layout.
import { esc } from './constants.js';
import { CARD_HEROES, cardBackgrounds } from './cards.js';

export const CARD_W = 1200;
export const CARD_H = 630;
const PAD = 50, COL_W = 560;
const fmt = n => Math.trunc(Number(n) || 0).toLocaleString('en-US');
// Clash glyphs average ~0.66em wide (measured in Chrome); shrink to fit `max`
// deterministically so preview and PNG agree, then ellipsis is the last resort.
const fitSize = (text, size, max, min = Math.round(size * 0.6)) =>
    Math.max(min, Math.min(size, Math.floor(max / (String(text).length * 0.66 || 1))));

export function layout(data, design, { hero = 'none', bg = '' } = {}) {
    const ops = [];
    const right = design.heroSide !== 'left';
    const cx = right ? PAD : CARD_W - PAD - COL_W;
    const t = (text, x, y, size, o = {}) => ops.push({ op: 'text', text: String(text), x, y, size, weight: 800, color: '#ffffff', stroke: design.stroke, align: 'left', ...o });
    const plate = (x, y, w, h, r = 14) => ops.push({ op: 'rect', x, y, w, h, radius: r, fill: design.plate, stroke: design.plateStroke, lineWidth: 3 });
    const img = (src, x, y, w, h, fit = 'contain', alignY = 'center') => { if (src) ops.push({ op: 'image', src, x, y, w, h, fit, alignY }); };

    // Background: loading screen (cover) or gradient; unknown id -> first gradient.
    const backgrounds = cardBackgrounds();
    const b = backgrounds.find(x => x.id === bg) || backgrounds.find(x => x.gradient);
    if (b.file) img(b.file, 0, 0, CARD_W, CARD_H, 'cover');
    else ops.push({ op: 'gradient', x: 0, y: 0, w: CARD_W, h: CARD_H, dir: 'd', stops: b.gradient });
    // Scrim behind the text column so white text stays legible on bright art.
    ops.push({ op: 'gradient', x: 0, y: 0, w: CARD_W, h: CARD_H, dir: right ? 'h' : 'h-rev',
        stops: [[0, design.scrim], [0.5, design.scrim], [0.78, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']] });
    const h = CARD_HEROES.find(x => x.id === hero);
    if (h?.file) img(h.file, right ? 640 : 20, 30, 540, CARD_H - 30, 'contain', 'bottom');

    // Header: TH, name, subline with the clan badge.
    plate(cx, 40, COL_W, 140, 18);
    img(data.th?.img, cx + 14, 50, 120, 120);
    t(data.name, cx + 148, 80, fitSize(data.name, 52, COL_W - 168, 32), { max: COL_W - 168 });
    const sub = [data.tag, data.role].filter(Boolean).join('  ·  ');
    t(sub, cx + 148, 122, 22, { weight: 500, max: COL_W - 168 });
    if (data.clan) {
        const bx = data.clan.badge ? cx + 186 : cx + 148;
        img(data.clan.badge, cx + 148, 140, 32, 32);
        t(data.clan.name, bx, 157, 22, { weight: 500, max: COL_W - (bx - cx) - 20 });
    }

    if (data.type === 'profile') {
        plate(cx, 200, COL_W, 180);
        img(data.league?.icon, cx + 16, 210, 160, 160);
        const tx = data.league?.icon ? cx + 196 : cx + 24;
        t(fmt(data.trophies), tx, 270, fitSize(fmt(data.trophies), 96, COL_W - (tx - cx) - 20), { color: design.accent });
        t(data.league?.name || '', tx, 346, 26, { weight: 500, max: COL_W - (tx - cx) - 20 });
        const gap = 16, w = (COL_W - gap * 3) / 4;
        data.stats.forEach((s, i) => {
            const x = cx + i * (w + gap);
            plate(x, 400, w, 170, 14);
            img(s.icon, x + w / 2 - 28, 412, 56, 56);
            t(fmt(s.value), x + w / 2, 500, fitSize(fmt(s.value), 36, w - 16), { align: 'center', max: w - 12 });
            t(s.label, x + w / 2, 546, fitSize(s.label, 18, w - 16), { align: 'center', weight: 500, max: w - 12 });
        });
    } else {
        const heroes = data.heroes.slice(0, 7);
        // Columns spread over the real hero count so 3-digit levels fit.
        const n = Math.max(heroes.length, 5), gap = 8, w = (COL_W - 24 - gap * (n - 1)) / n;
        const icon = Math.min(w - 8, 80), x0 = cx + 12 + (COL_W - 24 - (n * w + gap * (n - 1))) / 2;
        plate(cx, 200, COL_W, 150);
        heroes.forEach((hr, i) => {
            const x = x0 + i * (w + gap), label = hr.level >= hr.max && hr.max ? `${hr.level} MAX` : `${hr.level}/${hr.max}`;
            img(hr.icon, x + (w - icon) / 2, 214, icon, icon);
            t(label, x + w / 2, 214 + icon + 24, fitSize(label, 22, w - 4, 12), { align: 'center', max: w - 2,
                color: label.endsWith('MAX') ? design.accent : '#ffffff' });
        });
        if (!heroes.length) t('No heroes yet', cx + COL_W / 2, 275, 28, { align: 'center' });
        plate(cx, 370, COL_W, 210);
        data.groups.forEach((g, i) => {
            const y = 386 + i * 64;
            t(g.label, cx + 20, y + 14, 24, { weight: 600 });
            t(`${g.pct}%`, cx + COL_W - 20, y + 14, 26, { align: 'right', color: design.accent });
            ops.push({ op: 'rect', x: cx + 20, y: y + 32, w: COL_W - 40, h: 18, radius: 9, fill: design.barBg });
            if (g.pct > 0) ops.push({ op: 'rect', x: cx + 20, y: y + 32, w: (COL_W - 40) * g.pct / 100, h: 18, radius: 9, fill: design.bar });
        });
    }
    t('99N  ·  fthyll.github.io/99N', cx + 6, 598, 18, { weight: 500 });
    if (design.frame) ops.push({ op: 'rect', x: design.frameW / 2, y: design.frameW / 2, w: CARD_W - design.frameW, h: CARD_H - design.frameW,
        radius: design.radius, fill: null, stroke: design.frame, lineWidth: design.frameW });
    return ops;
}

// ---- HTML preview ----
const css = s => esc(String(s ?? ''));
function gradientCss(o) {
    const dir = { h: 'to right', 'h-rev': 'to left', v: 'to bottom', d: '135deg' }[o.dir] || 'to bottom';
    return `linear-gradient(${dir}, ${o.stops.map(([p, c]) => `${css(c)} ${p * 100}%`).join(', ')})`;
}
export function cardMarkup(ops) {
    const box = o => `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px`;
    return ops.map(o => {
        if (o.op === 'image') return `<img class="cs-op" src="${esc(o.src)}" alt="" draggable="false" style="${box(o)};object-fit:${o.fit};object-position:center ${o.alignY === 'bottom' ? 'bottom' : 'center'}">`;
        if (o.op === 'gradient') return `<div class="cs-op" style="${box(o)};background:${gradientCss(o)}"></div>`;
        if (o.op === 'rect') return `<div class="cs-op" style="${box(o)};border-radius:${o.radius || 0}px;${o.fill ? `background:${css(o.fill)};` : ''}${o.stroke ? `box-shadow:inset 0 0 0 ${o.lineWidth}px ${css(o.stroke)};` : ''}"></div>`;
        const shift = { left: '0', center: '-50%', right: '-100%' }[o.align];
        return `<div class="cs-op cs-text" style="left:${o.x}px;top:${o.y - o.size / 2}px;font-size:${o.size}px;line-height:${o.size}px;font-weight:${o.weight};color:${css(o.color)};-webkit-text-stroke:${Math.max(2, o.size / 10) * 2}px ${css(o.stroke)};${o.max ? `max-width:${o.max}px;` : ''}transform:translateX(${shift})">${esc(o.text)}</div>`;
    }).join('');
}

// ---- Canvas painter (browser only) ----
const loadImage = src => new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`image failed: ${src}`));
    im.src = src;
});

function roundPath(ctx, o) {
    ctx.beginPath();
    ctx.roundRect(o.x, o.y, o.w, o.h, o.radius || 0);
}

function drawImage(ctx, im, o) {
    const nw = im.naturalWidth, nh = im.naturalHeight;
    if (o.fit === 'cover') {
        const s = Math.max(o.w / nw, o.h / nh), sw = o.w / s, sh = o.h / s;
        ctx.drawImage(im, (nw - sw) / 2, (nh - sh) / 2, sw, sh, o.x, o.y, o.w, o.h);
        return;
    }
    const s = Math.min(o.w / nw, o.h / nh), dw = nw * s, dh = nh * s;
    const dy = o.alignY === 'bottom' ? o.y + o.h - dh : o.y + (o.h - dh) / 2;
    ctx.drawImage(im, o.x + (o.w - dw) / 2, dy, dw, dh);
}

function linear(ctx, o) {
    const [x0, y0, x1, y1] = { h: [o.x, 0, o.x + o.w, 0], 'h-rev': [o.x + o.w, 0, o.x, 0], v: [0, o.y, 0, o.y + o.h], d: [o.x, o.y, o.x + o.w, o.y + o.h] }[o.dir];
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [p, c] of o.stops) g.addColorStop(p, c);
    return g;
}

/** Draw ops -> 1200x630 canvas. Images are same-origin local files, so the canvas stays untainted. */
export async function paintCard(ops, doc = document) {
    await Promise.all([doc.fonts.load('800 56px Clash'), doc.fonts.load('500 24px Clash')]);
    const srcs = [...new Set(ops.filter(o => o.op === 'image').map(o => o.src))];
    const images = new Map(await Promise.all(srcs.map(async s => [s, await loadImage(s).catch(() => null)])));
    const canvas = doc.createElement('canvas');
    canvas.width = CARD_W; canvas.height = CARD_H;
    const ctx = canvas.getContext('2d');
    ctx.save();
    roundPath(ctx, { x: 0, y: 0, w: CARD_W, h: CARD_H, radius: 18 });
    ctx.clip();
    for (const o of ops) {
        if (o.op === 'image') { const im = images.get(o.src); if (im) drawImage(ctx, im, o); }
        else if (o.op === 'gradient') { ctx.fillStyle = linear(ctx, o); ctx.fillRect(o.x, o.y, o.w, o.h); }
        else if (o.op === 'rect') {
            roundPath(ctx, o);
            if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
            if (o.stroke) {
                // Inset stroke, matching the preview's inset box-shadow.
                ctx.save(); ctx.clip(); ctx.lineWidth = o.lineWidth * 2; ctx.strokeStyle = o.stroke; ctx.stroke(); ctx.restore();
            }
        } else if (o.op === 'text' && o.text) {
            ctx.font = `${o.weight} ${o.size}px Clash, sans-serif`;
            ctx.textAlign = o.align; ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            let text = o.text;
            if (o.max) while (text.length > 1 && ctx.measureText(text).width > o.max) text = text.slice(0, -2) + '…';
            ctx.lineWidth = Math.max(2, o.size / 10) * 2; ctx.strokeStyle = o.stroke; ctx.strokeText(text, o.x, o.y);
            ctx.fillStyle = o.color; ctx.fillText(text, o.x, o.y);
        }
    }
    ctx.restore();
    return canvas;
}
