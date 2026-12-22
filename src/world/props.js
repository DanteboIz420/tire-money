import * as THREE from 'three';
import { Builder, MAT, newId } from '../gfx/builder.js';
import { rng, TAU, lerp } from '../util.js';

const M = MAT;
export const PAL = { walls: [0xefe3cf, 0xd98a6a, 0x8fb0c4, 0xb9c4a0, 0xe8b3a4, 0xe6bd6a, 0xf3efe6, 0xc26a55, 0x9d8fb5, 0x7fa79e], roofs: [0xb9553f, 0x55677c, 0x7d4a4a, 0x4d5a66], trim: 0xf6f0e4, dark: 0x2b2c36, metal: 0xaeb4ba };

// ---- windows, doors, roof clutter ----
function win(b, x, y, z, ry, w, h, id, { frame = PAL.trim, sill = true, shutter = null, ac = false } = {}) {
  b.push(x, y, z, ry);
  const t = .10, gid = id + 3; b.raw([-w / 2, 0, .02, w / 2, 0, .02, w / 2, h, .02, -w / 2, h, .02], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 0, 2, 3], 0x8fb0c8, M.GLASS, gid + (((x * 7 + y * 13 + z * 5) % 40 + 40) % 40), .8);
  const f = (cx, cy, ww, hh, d) => b.box(cx, cy, d / 2, ww, hh, d, frame, 0, { id: id + 1, lw: .7 });
  f(-w / 2 - t / 2, -t, t, h + t * 2, .09); f(w / 2 + t / 2, -t, t, h + t * 2, .09); f(0, h, w, t, .09); f(0, -t, w, t, .09); f(0, h * .52, w, .05, .06); if (w > 1.1) f(0, 0, .05, h, .06);
  if (sill) b.box(0, -t - .09, .12, w + .42, .09, .26, frame, 0, { id: id + 2, lw: .8, bottom: true });
  if (shutter !== null) for (const q of [-1, 1]) b.box(q * (w / 2 + t + .27), -.04, .04, .46, h + .08, .06, shutter, M.SHUTTER, { id: id + 4, lw: .8 });
  if (ac) { b.box(.1, -1.0, .30, .86, .60, .40, 0xe8e6df, 0, { id: id + 5, lw: 1, bottom: true }); b.push(.1, -.7, .505, 0, Math.PI / 2); b.cyl(0, 0, 0, .2, .2, .01, 0x54565e, 0, { id: id + 6, lw: .8, seg: 12 }); b.pop(); }
  b.pop();
}
const roofUnit = (b, x, y, z, R) => { const k = R(); if (k < .4) { b.box(x, y, z, 1.7, .95, 1.1, 0xdfe0dc, 0, { ry: R.int(0, 1) * Math.PI / 2 }); b.cyl(x - .35, y + .95, z, .34, .34, .06, 0x4a4d57, 0, { seg: 14 }); b.cyl(x + .42, y + .95, z, .34, .34, .06, 0x4a4d57, 0, { seg: 14 }); } else if (k < .6) { b.cyl(x, y + .5, z, .85, .85, 1.5, 0xc9a27a, M.WOOD, { seg: 16 }); b.cyl(x, y + 2, z, .98, .02, .6, 0x7c5a4b, 0, { seg: 16 }); for (let i = 0; i < 4; i++) b.box(x + (i & 1 ? .5 : -.5), y, z + (i & 2 ? .5 : -.5), .1, .5, .1, PAL.dark); } else if (k < .8) { b.cyl(x, y, z, .16, .16, .8, PAL.metal, M.METAL, { seg: 10 }); b.cyl(x, y + .75, z, .34, .22, .22, PAL.metal, M.METAL, { seg: 10 }); b.box(x + .9, y, z + .3, .8, .5, .8, 0xc9cbca); } else { b.box(x, y, z, 1.6, .30, 1.6, 0x8d99a3); b.box(x, y + .30, z, 1.4, .05, 1.4, 0x9cc3d6, M.GLASS, { lw: 1 }); } };

export function building(b, o, R) {
  const { x, z, ry, w, d, floors, wall, style } = o, fh = 3.2, base = .14, g = style === 'shop' ? 3.6 : 3.5, H = g + (floors - 1) * fh + (style === 'shop' ? .3 : .5), id = newId(); b.push(x, base, z, ry);
  const wallMat = style === 'ware' ? M.CORR : M.WALL; b.box(0, 0, 0, w, H, d, wall, wallMat, { id, lw: 2, top: 0xb9b2aa, topMat: 0 });
  if (style !== 'ware') { b.box(0, 0, 0, w + .12, .5, d + .12, 0x8f8a8c, 0, { id: id + 1 }); if (style !== 'shop') b.box(0, g - .12, 0, w + .16, .2, d + .16, PAL.trim, 0, { id: id + 2, bottom: true }); }
  const shutter = R() < .45 && style === 'town' ? R.pick([0x4f7d74, 0x3f5c80, 0x8b3f45, 0x5b6b4a]) : null;
  // upper windows, all four sides
  const sides = [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]];
  for (let s = 0; s < 4; s++) { const [sx, sz, sr, len] = sides[s], n = Math.max(1, Math.round((len - 1) / (style === 'modern' ? 2.9 : 2.6))); for (let f = 1; f < floors; f++) for (let i = 0; i < n; i++) { const u = (i + .5 - n / 2) * (len - 1) / n, cx = sx + (s < 2 ? (s ? -u : u) : 0), cz = sz + (s >= 2 ? (s === 2 ? -u : u) : 0); win(b, cx, g + (f - 1) * fh + .85, cz, sr, style === 'modern' ? 1.7 : 1.05, style === 'modern' ? 1.45 : 1.6, id + 4, { shutter, sill: style !== 'modern', ac: s > 1 && R() < .22, frame: style === 'modern' ? 0x3a3d49 : PAL.trim });
      if (style === 'modern' && s === 0 && (i + f) % 2 === 0) { b.box(cx, g + (f - 1) * fh + .15, d / 2 + .55, 2.5, .14, 1.1, 0xd9d4ca, 0, { bottom: true }); b.box(cx, g + (f - 1) * fh + .29, d / 2 + 1.05, 2.5, .85, .07, 0x5f7f8c, 0, { lw: 1 }); if (R() < .5) b.sphere(cx + .7, g + (f - 1) * fh + .75, d / 2 + .65, .34, 0x7fa34d, M.LEAF, { seg: 8 }); } } }
  // street front
  if (style === 'ware') { const c = R.pick([0xd9d4ca, 0xe0b04a, 0x6f8fa3]); b.box(0, 0, d / 2 + .03, Math.min(5, w * .5), 3.2, .1, c, M.SHUTTER, { lw: 1 }); b.box(w * .36, 0, d / 2 + .03, 1.1, 2.2, .08, 0x4b5563); }
  else {
    const n = Math.max(2, Math.round(w / 4)), aw = R.pick([[0xd8463c, 0xf6efe0], [0x2f7f86, 0xf6efe0], [0xe5a93b, 0xf6efe0], [0x3f5c94, 0xf6efe0]]); for (let i = 0; i < n; i++) { const u = (i + .5 - n / 2) * (w - .6) / n, ww = (w - .6) / n - .7; if (i === (n >> 1)) { b.box(u, .02, d / 2 + .03, 1.25, 2.45, .08, R.pick([0x4f6f63, 0x7b3b3a, 0x33475f]), 0, { lw: 1 }); b.box(u, 1.2, d / 2 + .08, .8, 1.0, .02, 0x9cc3d6, M.GLASS); } else { win(b, u, .75, d / 2, 0, ww, 1.75, id + 4, { sill: false, frame: 0x3a3d49 }); } }
    if (style === 'shop' || R() < .6) { const L = w - .5, st = Math.round(L / .7); for (let i = 0; i < st; i++) { const a = -L / 2 + i * L / st, c = -L / 2 + (i + 1) * L / st, y0 = 3.15, y1 = 2.55, z0 = d / 2 + .05, z1 = d / 2 + 1.45; b.raw([a, y1, z1, c, y1, z1, c, y0, z0, a, y0, z0], [0, .92, .39, 0, .92, .39, 0, .92, .39, 0, .92, .39], null, [0, 1, 2, 0, 2, 3], aw[i % 2], 0, id + 10, 1); b.raw([a, y1 - .28, z1, c, y1 - .28, z1, c, y1, z1, a, y1, z1], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], null, [0, 1, 2, 0, 2, 3], aw[i % 2], 0, id + 11, 1); } }
    if (style === 'shop') { b.box(0, 3.25, d / 2 + .08, w * .7, .62, .14, R.pick([0x2b2c36, 0x8b3f45, 0x2f5d66]), 0, { lw: 1 }); for (let i = 0; i < 5; i++) b.box((i - 2) * w * .1, 3.42, d / 2 + .17, w * .06, .28, .03, 0xfaf3e2, 0, { lw: 0 }); }
  }
  // roof
  if (style === 'town' || (style === 'ware' && floors < 2 && R() < .6)) {
    const rh = style === 'ware' ? 1.5 : lerp(2.0, 3.0, R()), e = .45, a = w / 2 + e, c = d / 2 + e, col = o.roof, along = w >= d, rid = newId(); const L = along ? a : c, S = along ? c : a, sl = Math.hypot(S, rh), ny = S / sl, nz = rh / sl; b.push(0, H, 0, along ? 0 : Math.PI / 2);
    for (const q of [1, -1]) b.raw(q > 0 ? [-L, -.1, S, L, -.1, S, L, rh, 0, -L, rh, 0] : [L, -.1, -S, -L, -.1, -S, -L, rh, 0, L, rh, 0], [0, ny, q * nz, 0, ny, q * nz, 0, ny, q * nz, 0, ny, q * nz], [0, 0, L * 2, 0, L * 2, sl, 0, sl], [0, 1, 2, 0, 2, 3], col, style === 'ware' ? M.CORR : M.ROOF, rid + (q > 0 ? 0 : 1), 2);
    for (const q of [1, -1]) b.raw([q * (L - e), 0, q * (S - e), q * (L - e), 0, -q * (S - e), q * (L - e), rh * .93, 0], [q, 0, 0, q, 0, 0, q, 0, 0], [0, 0, S, 0, S / 2, rh], [0, 1, 2], wall, wallMat, id, 1);
    b.box(0, rh - .06, 0, L * 2 + .1, .16, .34, 0x8a5146, 0, { lw: 1 });
    if (style === 'town') { const n = Math.max(1, (L / 2.6) | 0); for (let i = 0; i < n; i++) for (const q of [1, -1]) { const u = (i + .5 - n / 2) * 2 * L / n; b.push(u, rh * .22, q * S * .52, q > 0 ? 0 : Math.PI); b.box(0, 0, 0, 1.25, 1.35, 1.6, wall, 0, { lw: 1 }); win(b, 0, .35, .8, 0, .7, .8, id + 4, { sill: false }); b.box(0, 1.35, .06, 1.55, .12, 1.8, col, 0, { lw: 1, bottom: true }); b.pop(); } b.box(L * .55, rh * .45, S * .12, .8, 1.7 + rh * .3, .6, 0xa9604c, M.BRICK); b.cyl(L * .55, rh * .75 + 1.7, S * .12, .14, .12, .4, 0x54434a, 0, { seg: 8 }); } b.pop();
  } else {
    const p = .42; for (const [px, pz, pw, pd] of [[0, d / 2 - .13, w, .26], [0, -d / 2 + .13, w, .26], [w / 2 - .13, 0, .26, d - .52], [-w / 2 + .13, 0, .26, d - .52]]) b.box(px, H, pz, pw + .06, p, pd + .06, PAL.trim, 0, { id: id + 12, lw: 1 });
    const n = R.int(2, 4); for (let i = 0; i < n; i++) roofUnit(b, R.range(-.34, .34) * w, H, R.range(-.32, .32) * d, R);
    if (floors > 2) { b.box(w * .22, H, -d * .22, 2.4, 2.3, 2.8, wall, M.WALL); b.box(w * .22, H + 2.3, -d * .22, 2.7, .16, 3.1, PAL.trim); b.tube([-w * .3, H, -d * .3], [-w * .3, H + 3.4, -d * .3], .04, PAL.dark); for (let i = 0; i < 4; i++) b.tube([-w * .3 - .6 + i * .05, H + 2.2 + i * .35, -d * .3], [-w * .3 + .6 - i * .05, H + 2.2 + i * .35, -d * .3], .022, PAL.dark); }
    if (R() < .35) { const c = R.pick([0x7fa34d, 0x93b35a]); for (let i = 0; i < 4; i++) { b.box(-w * .3 + i * 1.4, H, d * .28, 1.1, .45, .8, 0x9a6a4b, M.WOOD); b.sphere(-w * .3 + i * 1.4, H + .75, d * .28, .55, c, M.LEAF, { seg: 8 }); } }
  }
  b.pop(); return H;
}

export function tree(b, x, y, z, s, col, R, kind = 'round') {
  const id = newId(); b.push(x, y, z, R() * TAU, 0, 0, s);
  if (kind === 'cypress') { b.tube([0, 0, 0], [0, 1, 0], .16, 0x5b4238); for (const [h, r] of [[1.6, .8], [2.7, .86], [3.9, .70], [5.0, .44]]) b.sphere(0, h, 0, r, col, M.LEAF, { id, lw: 1, seg: 12, s: [1, 1.35, 1] }); }
  else { b.tube([0, 0, 0], [.1, 2.2, 0], .24, 0x5b4238, M.WOOD, { r1: .16 }); b.tube([.1, 1.9, 0], [1.0, 3.1, .3], .12, 0x5b4238); b.tube([.1, 1.9, 0], [-.8, 3.2, -.4], .12, 0x5b4238);
    const n = 7; b.sphere(0, 3.9, 0, 1.75, col, M.LEAF, { id, seg: 14 }); for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * .5, r = 1.25 + R() * .4; b.sphere(Math.cos(a) * r, 3.2 + R() * 1.0, Math.sin(a) * r, .95 + R() * .35, col, M.LEAF, { id: id + (i % 3), seg: 11 }); } b.sphere(.2, 5.0, .1, 1.15, col, M.LEAF, { id: id + 1, seg: 12 }); }
  b.pop();
}
export function lamp(b, x, y, z, ry, tall = 6.2) {
  b.push(x, y, z, ry); const c = 0x24454a; b.cyl(0, 0, 0, .24, .15, .5, c, 0, { seg: 10 }); b.tube([0, .4, 0], [0, tall, 0], .072, c, 0, { r1: .055 }); b.tube([0, tall * .82, 0], [0, tall, 1.0], .035, c); b.tube([0, tall, -.1], [0, tall, 1.6], .05, c);
  b.push(0, tall - .05, 1.45); b.cyl(0, -.42, 0, .12, .24, .34, 0xffe3a6, M.GLOW, { seg: 6, flat: true }); b.cyl(0, -.08, 0, .32, .06, .22, c, 0, { seg: 6 }); b.pop(); b.box(0, tall * .55, .42, .06, 1.2, .66, [.85, .27, .23], 0, { lw: 1 }); b.pop();
}
export function container(b, x, y, z, ry, col, long = 12.2) {
  const w = 2.44, h = 2.6, id = newId(); b.push(x, y, z, ry); b.box(0, 0, 0, w, h, long, col, M.CORR, { id, lw: 2 });
  const d = col.map ? col : [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255], k = d.map(v => v * .82);
  for (const qx of [-1, 1]) for (const qz of [-1, 1]) b.box(qx * (w / 2 - .06), 0, qz * (long / 2 - .06), .18, h + .02, .18, k, 0, { id: id + 1, lw: .8 });
  for (const q of [-1, 1]) { b.box(q * (w / 2), h - .14, 0, .1, .16, long, k, 0, { id: id + 1, lw: .8 }); b.box(q * (w / 2), 0, 0, .1, .16, long, k, 0, { id: id + 1, lw: .8 }); b.box(0, h - .14, q * long / 2, w, .16, .1, k, 0, { id: id + 1, lw: .8 }); }
  for (const u of [-.75, -.32, .32, .75]) b.tube([u, .15, long / 2 + .07], [u, h - .2, long / 2 + .07], .028, 0xd9d9d4, M.METAL, { id: id + 2, lw: .7, seg: 6 }); b.box(0, .1, long / 2 + .02, .03, h - .3, .04, PAL.dark, 0, { id: id + 3 }); for (const u of [-.53, .53]) b.box(u, 1.05, long / 2 + .08, .34, .06, .05, 0xd9d9d4, 0, { id: id + 2 });
  b.pop();
}
export function rostral(b, x, z) { // the harbour beacon: red column, green ship prows, open flame
  b.push(x, .14, z, .6); const st = 0xc9bfb2, G = 0x2f7d63, RD = 0xc4473d;
  b.box(0, 0, 0, 9.0, .5, 9.0, st, M.STONE, { lw: 2 }); b.box(0, .5, 0, 7.6, .5, 7.6, 0xd3c9bc, M.STONE, { lw: 2 }); b.box(0, 1.0, 0, 5.4, 2.6, 5.4, st, M.STONE, { lw: 2 }); b.box(0, 3.6, 0, 6.0, .35, 6.0, 0xddd3c6, 0, { lw: 2, bottom: true });
  b.lathe([[2.35, 3.95], [2.5, 4.2], [2.25, 4.5], [2.0, 4.6], [1.92, 5.0], [1.66, 15.6], [1.9, 15.8], [2.0, 16.2]], [st, st, st, st, RD, RD, RD].map(v => [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]), 0, { seg: 24, lw: 2 });
  for (const h of [7.2, 9.6, 12.4]) { b.lathe([[1.94, h - .1], [1.97, h], [1.94, h + .1]], 0xa8372f, 0, { seg: 24, lw: 1 }); }
  for (const [h, off] of [[6.3, 0], [8.8, Math.PI / 4], [11.6, 0], [14.0, Math.PI / 4]]) for (let i = 0; i < 4; i++) { const a = off + i * Math.PI / 2; b.push(0, h, 0, a); b.push(0, 0, 1.55); b.extrude([[-.46, 0], [-.30, -.55], [.30, -.55], [.46, 0], [.40, .42], [-.40, .42]], 0, .5, G, 0, { lw: 1 }); b.extrude([[-.30, 0], [0, -.45], [.30, 0], [.22, .55], [-.22, .55]], .5, 1.15, 0x3b9276, 0, { lw: 1 }); b.tube([0, .3, 1.1], [0, 1.0, 1.55], .11, G, 0, { r1: .05 }); b.sphere(0, 1.05, 1.5, .17, 0xd6a94a, M.METAL, { seg: 8 }); b.pop(); b.pop(); }
  b.box(0, 16.2, 0, 4.7, .35, 4.7, G, 0, { lw: 2, bottom: true }); for (const q of [-1, 1]) for (let i = 0; i <= 8; i++) { const u = -2.2 + i * .55; b.tube([u, 16.5, q * 2.2], [u, 17.4, q * 2.2], .035, PAL.dark, 0, { seg: 5, id: 77 }); b.tube([q * 2.2, 16.5, u], [q * 2.2, 17.4, u], .035, PAL.dark, 0, { seg: 5, id: 77 }); }
  for (const q of [-1, 1]) { b.box(0, 17.36, q * 2.2, 4.5, .08, .1, PAL.dark, 0, { id: 77 }); b.box(q * 2.2, 17.36, 0, .1, .08, 4.5, PAL.dark, 0, { id: 77 }); }
  b.cyl(0, 16.55, 0, 1.3, 1.1, 1.0, RD, 0, { seg: 20, lw: 2 }); b.lathe([[.5, 17.5], [.45, 18.3], [1.25, 19.0], [1.35, 19.15], [1.1, 19.1], [.2, 18.8]], G, 0, { seg: 20, lw: 2 });
  for (const [a, y] of [[0, 1], [Math.PI, 1]]) { b.push(0, y, 0, a); b.push(0, 0, 3.3); b.box(0, 0, 0, 1.6, .7, 1.0, 0xe4ddd2, 0, { lw: 1 }); b.sphere(0, 1.25, 0, .62, 0xeee8dd, 0, { s: [1, 1.1, .8] }); b.sphere(0, 2.1, .05, .30, 0xeee8dd); b.tube([.5, 1.4, .1], [.95, .9, .5], .14, 0xeee8dd); b.tube([-.5, 1.4, .1], [-.7, 2.3, .3], .14, 0xeee8dd); b.sphere(0, .85, .5, .5, 0xe4ddd2, 0, { s: [1.3, .6, .9] }); b.pop(); b.pop(); }
  b.pop(); return new THREE.Vector3(x, .14 + 19.1, z);
}
export function exchange(b, x, z, ry) { // colonnaded hall with wide steps
  b.push(x, .14, z, ry); const W = 34, D = 17, st = 0xe6dccb, sh = 0xd4c8b6; b.lw = 1;
  for (let i = 0; i < 5; i++) b.box(0, i * .28, 0, W + 7 - i * 1.2, .28, D + 7 - i * 1.2, i % 2 ? st : sh, 0, { lw: 1 });
  b.push(0, 1.4, 0); b.box(0, 0, 0, W - 6, 8.4, D - 5.5, 0xf0d9a8, M.WALL, { lw: 2 });
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) b.lathe([[.62, 0], [.62, .3], [.50, .4], [.40, 6.6], [.55, 6.8], [.62, 7.0]], 0xf4ecdd, 0, { seg: 14, x: -W / 2 + 1.4 + i * (W - 2.8) / 8, y: 0, z: q * (D / 2 - 1.2), lw: 1 });
  for (let i = 1; i < 4; i++) for (const q of [-1, 1]) b.lathe([[.62, 0], [.62, .3], [.50, .4], [.40, 6.6], [.55, 6.8], [.62, 7.0]], 0xf4ecdd, 0, { seg: 14, x: q * (W / 2 - 1.4), y: 0, z: -D / 2 + 1.2 + i * (D - 2.4) / 4, lw: 1 });
  for (let i = 0; i < 7; i++) win(b, -10.5 + i * 3.5, 1.0, (D - 5.5) / 2, 0, 1.7, 3.6, 40, { sill: false });
  b.box(0, 7.0, 0, W + .4, 1.1, D + .4, st, 0, { lw: 2, bottom: true }); b.box(0, 8.1, 0, W + 1.3, .35, D + 1.3, 0xf4ecdd, 0, { lw: 2, bottom: true }); b.box(0, 8.45, 0, W - 5, 2.6, D - 5, 0xf0d9a8, M.WALL, { lw: 2 });
  const r = (D - 4) / 2, L = (W - 4) / 2, h = 3.0, sl = Math.hypot(r, h); b.push(0, 11.05, 0); for (const q of [1, -1]) b.raw(q > 0 ? [-L, 0, r, L, 0, r, L, h, 0, -L, h, 0] : [L, 0, -r, -L, 0, -r, -L, h, 0, L, h, 0], Array(4).fill([0, r / sl, q * h / sl]).flat(), [0, 0, L * 2, 0, L * 2, sl, 0, sl], [0, 1, 2, 0, 2, 3], 0x6d8596, M.ROOF, 60 + q, 2); for (const q of [1, -1]) b.raw([q * (L - .3), 0, q * r, q * (L - .3), 0, -q * r, q * (L - .3), h, 0], Array(3).fill([q, 0, 0]).flat(), null, [0, 1, 2], st, 0, 63, 2); b.pop();
  b.push(0, 8.8, D / 2 - .4); b.box(0, 0, 0, 7, .8, 1.6, sh, 0, { lw: 1 }); for (const u of [-2.2, -.7, .9, 2.3]) { b.sphere(u, 1.5, 0, .62, 0xf4ecdd, 0, { s: [.9, 1.3, .8] }); b.sphere(u + .1, 2.55, 0, .3, 0xf4ecdd); b.tube([u + .3, 1.9, .1], [u + .9, 2.7, .2], .13, 0xf4ecdd); } b.pop();
  b.pop(); b.pop();
}
export function gasStation(b, x, z, ry) {
  b.push(x, .14, z, ry); b.box(0, 0, 0, 17, .06, 12, 0xb8b3b4, M.PLAZA, { lw: 1 }); const RD = 0xe04a3c, Wt = 0xf6f1e6;
  for (const u of [-5, 5]) { b.box(u, 0, 0, 1.4, .22, 5.2, 0xf2c14a, 0); for (const v of [-1.5, 1.5]) { b.box(u, .22, v, .8, 1.9, .55, RD, 0, { lw: 2 }); b.box(u, 1.3, v, .84, .5, .4, 0x24303c, M.GLASS); b.box(u, 2.12, v, .9, .22, .62, Wt); b.tube([u + .42, 1.5, v + .1], [u + .62, .7, v + .5], .035, 0x222228); } b.tube([u, 0, 0], [u, 5.0, 0], .19, Wt, 0, { lw: 1 }); }
  b.box(0, 5, 0, 17.5, .85, 9.2, RD, 0, { lw: 2, top: Wt, bottom: true }); b.box(0, 5.28, 0, 17.6, .26, 9.3, Wt, 0, { lw: .7 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) b.push(-6.8 + i * 2.7, 5.95, -2.9 + j * 2.9, 0, -.16).box(0, 0, 0, 2.4, .08, 2.5, 0x27405f, M.GLASS, { lw: 1 }).pop();
  b.push(0, 0, -9.5); b.box(0, 0, 0, 14, 3.6, 5.2, Wt, M.WALL, { lw: 2 }); for (let i = 0; i < 4; i++) win(b, -5 + i * 3.1, .5, 2.6, 0, 2.5, 2.2, 90, { sill: false, frame: 0x3a3d49 }); b.box(0, 3.0, 2.7, 14.2, .6, .2, RD); b.box(0, 3.6, 0, 14.4, .3, 5.6, 0xc9c4ba); roofUnit(b, 3, 3.9, 0, rng(4)); roofUnit(b, -3.5, 3.9, -.5, rng(9)); b.pop();
  b.push(10.6, 0, 6); b.box(0, 0, 0, .3, 6.2, .3, Wt); b.box(0, 4.0, 0, 2.6, 3.0, .5, RD, 0, { lw: 2 }); for (let i = 0; i < 3; i++) b.box(0, 4.35 + i * .85, .27, 2.0, .55, .03, i === 2 ? 0xf2c14a : Wt, 0, { lw: .7 }); b.pop(); b.pop();
}
export function crane(b, x, z, ry) {
  b.push(x, .1, z, ry); const Y = 0xe5a02f, D = 0x3a3d49; for (const u of [-6, 6]) for (const v of [-5, 5]) { b.box(u, 0, v, 1.2, .9, 2.2, D); b.box(u, .9, v, .75, 15, .75, Y, 0, { lw: 2 }); } for (const v of [-5, 5]) { b.box(0, 9, v, 12, .8, .7, Y, 0, { lw: 2, bottom: true }); b.tube([-6, 1.5, v], [6, 9, v], .18, Y); b.tube([6, 1.5, v], [-6, 9, v], .18, Y); }
  for (const u of [-6, 6]) b.box(u, 15.6, 0, .8, .8, 11, Y, 0, { lw: 2, bottom: true }); for (const v of [-1.6, 1.6]) b.box(-7, 16.4, v, 44, 1.0, .55, Y, 0, { lw: 2, bottom: true }); for (let i = 0; i < 14; i++) b.box(-27.5 + i * 3.1, 16.6, 0, .2, .3, 3.0, Y, 0, { lw: .6 }); b.box(3, 17.4, 0, 6, 3.0, 4.2, 0xf1ebdf, M.CORR, { lw: 2 }); b.box(-16, 14.6, 0, 2.2, 1.9, 2.4, 0xd8463c, 0, { lw: 2, bottom: true }); for (const q of [-.8, .8]) b.tube([-16 + q, 14.6, 0], [-16 + q, 7.2, 0], .04, D); container(b, -16, 4.6, 0, 0, 0xd8463c, 6.1); b.tube([0, 17, 0], [0, 25, 0], .3, Y, 0, { lw: 2 }); b.tube([0, 25, 0], [-27, 17.4, 0], .09, D); b.tube([0, 25, 0], [13, 17.4, 0], .09, D); b.pop();
}
export function lighthouse(b, x, z) {
  b.push(x, .14, z); b.cyl(0, 0, 0, 4.6, 4.4, 1.2, 0xc9bfb2, M.STONE, { seg: 24, lw: 2 }); const R = [.85, .27, .23], W = [.96, .93, .87]; b.lathe([[3.0, 1.2], [2.72, 4.2], [2.72, 4.2], [2.45, 7.2], [2.45, 7.2], [2.18, 10.2], [2.18, 10.2], [1.95, 12.8]], [W, W, R, R, W, W, R], 0, { seg: 26, lw: 2 }); b.cyl(0, 12.8, 0, 2.7, 2.7, .3, 0x3a3d49, 0, { seg: 20, lw: 2 }); b.cyl(0, 13.1, 0, 1.25, 1.25, 1.9, 0xffe7ad, M.GLOW, { seg: 10, lw: 1 }); b.cyl(0, 15.0, 0, 1.75, .1, 1.3, R, 0, { seg: 16, lw: 2 }); b.sphere(0, 16.4, 0, .22, 0xd6a94a, M.METAL); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; b.tube([Math.cos(a) * 2.5, 13.1, Math.sin(a) * 2.5], [Math.cos(a) * 2.5, 14.0, Math.sin(a) * 2.5], .035, 0x3a3d49, 0, { seg: 5, id: 78 }); } b.lathe([[2.46, 13.96], [2.54, 14.0], [2.46, 14.05]], 0x3a3d49, 0, { seg: 20, id: 78 }); b.pop();
}
export function tyreTotem(b, x, z) { // three giant tyres, stacked
  b.push(x, .14, z); b.cyl(0, 0, 0, 4.6, 4.4, .7, 0xc9bfb2, M.STONE, { seg: 28, lw: 2 }); let y = .7; const c = [0x2c2b33, 0xf1ebdf, 0x2c2b33]; for (let i = 0; i < 3; i++) { const R = 3.2 - i * .28, h = 1.75; b.lathe([[1.5, y + .1], [R - .35, y], [R, y + .35], [R, y + h * .33], [R - .10, y + h * .36], [R - .10, y + h * .64], [R, y + h * .67], [R, y + h - .35], [R - .35, y + h], [1.5, y + h - .1], [1.45, y + .1]], c[i], M.RUBBER, { seg: 32, lw: 2, x: i % 2 ? .22 : -.12, z: i % 2 ? -.15 : .1 }); for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; b.push(i % 2 ? .22 : -.12, y, i % 2 ? -.15 : .1, -a); b.box(R - .04, .35, 0, .12, .24, .34, c[i], 0, { id: 81 + k % 2, lw: .8 }); b.box(R - .04, h - .59, .2, .12, .24, .34, c[i], 0, { id: 83 + k % 2, lw: .8 }); b.pop(); } y += h; }
  b.tube([0, y - 1, 0], [0, y + 6, 0], .09, 0xe8e4da, M.METAL); b.pop(); return [x, y + 5.9, z];
}
export function tyreShop(b, x, z, ry) {
  b.push(x, .14, z, ry); const W = 19, D = 11, H = 5.6, col = 0xc4473d; b.box(0, 0, 0, W, H, D, col, M.CORR, { lw: 2 }); b.box(0, H, 0, W + .5, .4, D + .5, 0xf1ebdf, 0, { lw: 2, bottom: true });
  for (const [u, open] of [[-5.6, 1], [.4, 0]]) { b.box(u, 0, D / 2 + .02, 5.0, 4.0, .12, 0xf1ebdf, 0, { lw: 1 }); if (open) { b.box(u, 0, D / 2 + .06, 4.4, 3.6, .1, 0x201f27, 0, { lw: 1 }); b.box(u, 3.1, D / 2 + .10, 4.4, .55, .12, 0xb9b6b0, M.SHUTTER, { lw: 1 }); for (let i = 0; i < 4; i++) b.cyl(u - 1.5 + i, .1, D / 2 + .18, .42, .42, .02, 0x2c2b33, 0, { rx: Math.PI / 2, seg: 18 }); } else b.box(u, 0, D / 2 + .06, 4.4, 3.6, .1, 0xb9b6b0, M.SHUTTER, { lw: 1 }); }
  win(b, 6.6, 1.0, D / 2, 0, 3.0, 1.7, 90, { sill: false, frame: 0xf1ebdf }); b.box(4.0, 0, D / 2 + .05, 1.1, 2.3, .1, 0x27405f);
  const R = rng(3); for (let i = 0; i < 9; i++) { const u = -11.6 + (i % 3) * 1.0 - (i > 5 ? 1 : 0), v = D / 2 + .6 + ((i / 3) | 0) * 1.0, n = 2 + (R() * 4 | 0); for (let k = 0; k < n; k++) b.lathe([[.20, 0], [.38, 0], [.42, .05], [.42, .20], [.38, .25], [.20, .25], [.20, 0]], k % 4 === 3 ? 0xf1ebdf : 0x2c2b33, M.RUBBER, { seg: 16, x: u + (R() - .5) * .08, y: k * .25, z: v + (R() - .5) * .08, lw: 1 }); }
  roofUnit(b, 5, H + .4, -1, rng(5)); roofUnit(b, 1, H + .4, -2.5, rng(8)); for (let i = 0; i < 3; i++) b.box(-6 + i * 3.4, H + .4, -2.5, 2, .22, 3, 0x9cc3d6, M.GLASS, { lw: 1 }); b.pop();
}
export function boat(b, x, z, ry, s, col, sail) {
  b.push(x, -1.75, z, ry, 0, 0, s); const P = [[-1.1, -3.2], [1.1, -3.2], [1.3, -.5], [1.05, 1.8], [0, 4.0], [-1.05, 1.8], [-1.3, -.5]]; b.push(0, 0, 0, 0, Math.PI / 2); b.extrude(P, -1.0, .1, col, 0, { lw: 2 }); b.extrude(P.map(p => [p[0] * 1.05, p[1] * 1.03]), -1.12, -1.0, 0xf4ecdd, 0, { lw: 1 }); b.pop(); b.box(0, 1.02, -.6, 1.7, .9, 2.4, 0xf4ecdd, 0, { lw: 1, taper: .1 }); b.box(0, 1.35, .66, 1.3, .4, .04, 0x5f8ba3, M.GLASS); if (sail) { b.tube([0, 1, 1.0], [0, 8.5, 1.0], .07, 0xe8e4da); b.tube([0, 1.9, 1.0], [0, 1.9, -3.0], .06, 0xe8e4da); b.box(0, 1.95, -1.0, .26, .3, 3.6, sail, 0, { lw: 1 }); } b.pop();
}
