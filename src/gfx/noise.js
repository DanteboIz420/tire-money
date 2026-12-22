import * as THREE from 'three';
import { rng, clamp } from '../util.js';

// Tiling gradient + cellular noise, baked once to textures. The smoke, water, foliage and paint wear all read these.
const R = rng(77);
const PERM = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);

export function perlin3(x, y, z, per) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const u = fade(fx), v = fade(fy), w = fade(fz);
  const m = a => ((a % per) + per) % per;
  const g = (i, j, k) => { const h = G3[PERM[PERM[PERM[m(X + i)] + m(Y + j)] + m(Z + k)] % 12]; return h[0] * (fx - i) + h[1] * (fy - j) + h[2] * (fz - k); };
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w);
}

function cellPoints(n, seed, dims) {
  const r = rng(seed), a = new Float32Array(Math.pow(n, dims) * 3);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return a;
}
function worley3(x, y, z, n, pts) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = 9;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = (X + i + n) % n, cy = (Y + j + n) % n, cz = (Z + k + n) % n, q = (cx + cy * n + cz * n * n) * 3;
    const dx = X + i + pts[q] - x, dy = Y + j + pts[q + 1] - y, dz = Z + k + pts[q + 2] - z;
    const e = dx * dx + dy * dy + dz * dz; if (e < d) d = e;
  }
  return Math.sqrt(d);
}

// rgb = gradient, a = billowy value. Cauliflower lumps: inverted cellular noise over two octaves.
export function makeNoise3D(S = 48) {
  const p1 = cellPoints(4, 5, 3), p2 = cellPoints(8, 9, 3), v = new Float32Array(S * S * S);
  let i = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x / S, b = y / S, c = z / S;
    const w1 = 1 - worley3(a * 4, b * 4, c * 4, 4, p1), w2 = 1 - worley3(a * 8, b * 8, c * 8, 8, p2);
    v[i++] = clamp(w1 * .72 + w2 * .3 + perlin3(a * 4, b * 4, c * 4, 4) * .22, 0, 1);
  }
  const at = (x, y, z) => v[((x + S) % S) + ((y + S) % S) * S + ((z + S) % S) * S * S];
  const d = new Uint8Array(S * S * S * 4); i = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = 3.2;
    d[i++] = clamp((at(x + 1, y, z) - at(x - 1, y, z)) * k * .5 + .5) * 255;
    d[i++] = clamp((at(x, y + 1, z) - at(x, y - 1, z)) * k * .5 + .5) * 255;
    d[i++] = clamp((at(x, y, z + 1) - at(x, y, z - 1)) * k * .5 + .5) * 255;
    d[i++] = at(x, y, z) * 255;
  }
  const t = new THREE.Data3DTexture(d, S, S, S);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// r: soft fbm, g: cells, b: white noise, a: brushy streaks
export function makeNoise2D(S = 256) {
  const p = cellPoints(16, 3, 2), r = rng(12), d = new Uint8Array(S * S * 4); let i = 0;
  const cell = (x, y, n) => {
    const X = Math.floor(x), Y = Math.floor(y); let e = 9;
    for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
      const q = ((X + k + n) % n + ((Y + j + n) % n) * n) * 3, dx = X + k + p[q] - x, dy = Y + j + p[q + 1] - y;
      e = Math.min(e, dx * dx + dy * dy);
    } return Math.sqrt(e);
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x / S, b = y / S;
    let f = 0, amp = .5, q = 4; for (let o = 0; o < 5; o++) { f += perlin3(a * q, b * q, o * 7.3, q) * amp; amp *= .55; q *= 2; }
    let s = 0; amp = .6; q = 4; for (let o = 0; o < 4; o++) { s += perlin3(a * q * 2, b * q * .5 * 2, 31 + o * 3.1, q * 2) * amp; amp *= .55; q *= 2; }
    d[i++] = clamp(f * 1.1 + .5) * 255; d[i++] = clamp(cell(a * 16, b * 16, 16)) * 255;
    d[i++] = r() * 255; d[i++] = clamp(s * 1.1 + .5) * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
