import * as THREE from 'three';
import { clamp, lerp } from '../util.js';
import { smin, smax } from '../car/shell.js';

// The whole island is one distance field: how far is this point from the nearest road edge, and from the shoreline.
// Kerbs, painted edge lines, building lots, collisions and foam all come from the same two numbers.
export const MAP = { x: -160, z: -160, s: 320, n: 1024 };
export const RB = [ // roundabouts
  { x: 0, z: 0, ri: 12.5, ro: 31 }, { x: 112, z: -22, ri: 10.5, ro: 28 }, { x: 58, z: 88, ri: 9, ro: 26 },
];
export const YARD = { x: -106, z: 24, hx: 34, hz: 42 };
const cr = (P, n = 14) => { // Catmull-Rom through the given points
  const o = []; for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
  } o.push(P[P.length - 1]); return o;
};
export const ROADS = [
  { p: cr([[0, 0], [40, 3], [76, -13], [112, -22]]), w: 7.2 },
  { p: cr([[112, -22], [125, 20], [104, 62], [58, 88]]), w: 7.2 },
  { p: cr([[58, 88], [42, 56], [12, 38], [0, 0]]), w: 7.0 },
  { p: cr([[0, 0], [-38, -5], [-70, 9], [-106, 22]]), w: 7.6 },
  { p: cr([[-98, 50], [-76, 84], [-30, 98], [14, 94], [58, 88]]), w: 7.2 },
  { p: cr([[0, 0], [-8, -42], [18, -80], [66, -86], [101, -64], [112, -22]]), w: 6.8 },
  { p: cr([[-110, 0], [-98, -46], [-62, -74], [-22, -72], [6, -68]]), w: 6.6 },
];
const FILL = [[-46, -36, 22], [54, -45, 26], [74, 24, 15], [-40, 74, 10]];

const seg = (px, pz, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], wx = px - a[0], wz = pz - a[1], t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), dx = wx - ex * t, dz = wz - ez * t; return dx * dx + dz * dz; };
const boxD = (x, z, c, r) => { const qx = Math.abs(x - c.x) - c.hx + r, qz = Math.abs(z - c.z) - c.hz + r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r; };

export class Field {
  constructor() {
    const n = MAP.n, h = MAP.s / n; this.h = h; const road = this.road = new Float32Array(n * n), land = this.land = new Float32Array(n * n), lamp = this.lamp = new Float32Array(n * n).fill(99);
    // evaluate on a coarse grid first, then refine: the field is smooth so bilinear is enough far from edges
    const boxes = ROADS.map(r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; r.p.forEach(p => { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }); return [a, b, c, d]; });
    const f = (x, z) => {
      let d = boxD(x, z, YARD, 12);
      for (const r of RB) d = smin(d, Math.hypot(x - r.x, z - r.z) - r.ro, 7);
      for (let i = 0; i < ROADS.length; i++) { const b = boxes[i], q = Math.max(b[0] - x, x - b[2], b[1] - z, z - b[3]); if (q > 48) continue; const p = ROADS[i].p; let m = 1e9; for (let k = 0; k < p.length - 1; k++) { const e = seg(x, z, p[k], p[k + 1]); if (e < m) m = e; } d = smin(d, Math.sqrt(m) - ROADS[i].w, 9); }
      return d;
    };
    const st = 4, cn = n / st + 1, co = new Float32Array(cn * cn); for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) co[i + j * cn] = f(MAP.x + (i * st + .5) * h, MAP.z + (j * st + .5) * h);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / st, v = j / st, a = u | 0, b = v | 0, s = u - a, t = v - b, q = a + b * cn; let d = lerp(lerp(co[q], co[q + 1], s), lerp(co[q + cn], co[q + cn + 1], s), t);
      const x = MAP.x + (i + .5) * h, z = MAP.z + (j + .5) * h; if (Math.abs(d) < 2.5) d = f(x, z); // exact near the kerb
      let L = d - 26; for (const c of FILL) L = smin(L, Math.hypot(x - c[0], z - c[1]) - c[2], 12); L = smax(L, -149 - x, 5); L = smax(L, x - 151, 10); L = smax(L, z - 118, 10); land[i + j * n] = L;
      for (const r of RB) d = Math.max(d, r.ri - Math.hypot(x - r.x, z - r.z)); road[i + j * n] = d;
    }
  }
  samp(a, x, z) { const n = MAP.n, u = clamp((x - MAP.x) / this.h - .5, 0, n - 1.001), v = clamp((z - MAP.z) / this.h - .5, 0, n - 1.001), i = u | 0, j = v | 0, s = u - i, t = v - j, q = i + j * n; return lerp(lerp(a[q], a[q + 1], s), lerp(a[q + n], a[q + n + 1], s), t); }
  r(x, z) { return this.samp(this.road, x, z); }
  l(x, z) { return this.samp(this.land, x, z); }
  grad(a, x, z, e = .7) { const gx = this.samp(a, x + e, z) - this.samp(a, x - e, z), gz = this.samp(a, x, z + e) - this.samp(a, x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; }
  addLamp(x, z) { const n = MAP.n, R = 11, h = this.h, i0 = Math.max(0, ((x - R - MAP.x) / h) | 0), i1 = Math.min(n - 1, ((x + R - MAP.x) / h) | 0), j0 = Math.max(0, ((z - R - MAP.z) / h) | 0), j1 = Math.min(n - 1, ((z + R - MAP.z) / h) | 0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(MAP.x + (i + .5) * h - x, MAP.z + (j + .5) * h - z), q = i + j * n; if (d < this.lamp[q]) this.lamp[q] = d; } }
  texture() { const n = MAP.n, d = new Uint16Array(n * n * 4), H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n * n; i++) { d[i * 4] = H(clamp(this.road[i], -60, 60)); d[i * 4 + 1] = H(clamp(this.land[i], -60, 60)); d[i * 4 + 2] = H(this.lamp[i]); d[i * 4 + 3] = 0; } const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

  // Traces the outline of {fn < 0} as closed loops, inside on the left.
  trace(fn, tol = .035) {
    const n = MAP.n, h = this.h, v = new Float32Array(n * n), next = new Map(), pt = new Map(); for (let i = 0; i < n * n; i++) v[i] = fn(this.road[i], this.land[i], MAP.x + (i % n + .5) * h, MAP.z + ((i / n | 0) + .5) * h);
    const T = { 1: [0, 3], 2: [1, 0], 4: [2, 1], 8: [3, 2], 3: [1, 3], 6: [2, 0], 12: [3, 1], 9: [0, 2], 7: [2, 3], 11: [1, 2], 13: [0, 1], 14: [3, 0], 5: [0, 3, 2, 1], 10: [1, 0, 3, 2] };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const o = i + j * n, a = v[o], b = v[o + 1], c = v[o + n + 1], d = v[o + n], k = (a < 0) | (b < 0) << 1 | (c < 0) << 2 | (d < 0) << 3; if (k === 0 || k === 15) continue;
      const E = [o * 2, (o + 1) * 2 + 1, (o + n) * 2, o * 2 + 1], P = [() => [i + a / (a - b), j], () => [i + 1, j + b / (b - c)], () => [i + d / (d - c), j + 1], () => [i, j + a / (a - d)]], t = T[k];
      for (let q = 0; q < t.length; q += 2) { next.set(E[t[q]], E[t[q + 1]]); for (const e of [t[q], t[q + 1]]) if (!pt.has(E[e])) { const g = P[e](); pt.set(E[e], [MAP.x + (g[0] + .5) * h, MAP.z + (g[1] + .5) * h]); } }
    }
    const loops = []; while (next.size) { let e = next.keys().next().value; const s = e, L = []; do { L.push(pt.get(e)); const m = next.get(e); next.delete(e); e = m; } while (e !== undefined && e !== s && next.has(e)); if (L.length > 8) loops.push(simplify(L, tol)); }
    return loops.filter(l => l.length > 3).map(p => ({ p, area: area(p) }));
  }
}
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function simplify(L, tol) {
  const keep = new Uint8Array(L.length), t2 = tol * tol, st = [[0, L.length >> 1], [L.length >> 1, L.length - 1]]; keep[0] = keep[L.length >> 1] = keep[L.length - 1] = 1;
  while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = seg(L[i][0], L[i][1], L[a], L[b]); if (d > m) { m = d; k = i; } } if (m > t2 || (b - a > 12)) { if (k < 0) k = (a + b) >> 1; keep[k] = 1; st.push([a, k], [k, b]); } }
  return L.filter((_, i) => keep[i]);
}
export const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// Fills traced loops with a flat surface at height y, plus an edge wall down to y0.
export function slab(b, loops, y, y0, col, mat, { wall = null, wallMat = 0, id, lw = 1 } = {}) {
  const outer = loops.filter(l => l.area > 0), holes = loops.filter(l => l.area < 0);
  for (const o of outer) {
    const hs = holes.filter(h => inPoly(o.p, h.p[0][0], h.p[0][1]) && !outer.some(q => q !== o && q.area < o.area && inPoly(o.p, q.p[0][0], q.p[0][1]) && inPoly(q.p, h.p[0][0], h.p[0][1])));
    const V = o.p.map(p => new THREE.Vector2(...p)), H = hs.map(h => h.p.map(p => new THREE.Vector2(...p))), f = THREE.ShapeUtils.triangulateShape(V, H), all = [...V, ...H.flat()], P = [], N = [], T = []; all.forEach(p => { P.push(p.x, y, p.y); N.push(0, 1, 0); T.push(p.x, p.y); });
    b.raw(P, N, T, f.map(t => { const [i, j, k] = t, A = all[i], B = all[j], C = all[k]; return (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0 ? [i, k, j] : [i, j, k]; }).flat(), col, mat, id, lw);
  }
  if (wall !== null) for (const l of loops) { let u = 0; const p = l.p, P = [], N = [], T = [], I = []; for (let i = 0; i <= p.length; i++) { const a = p[(i - 1 + p.length) % p.length], c = p[i % p.length], d = p[(i + 1) % p.length], ex = d[0] - a[0], ez = d[1] - a[1], q = Math.hypot(ex, ez) || 1; if (i) u += Math.hypot(c[0] - a[0], c[1] - a[1]); P.push(c[0], y, c[1], c[0], y0, c[1]); N.push(ez / q, 0, -ex / q, ez / q, 0, -ex / q); T.push(u, y, u, y0); if (i < p.length) { const k = i * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); } } b.raw(P, N, T, I, wall, wallMat, id, lw); }
}
