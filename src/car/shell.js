import * as THREE from 'three';

export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
export const smin = (a, b, k) => -smax(-a, -b, k);

// Turns an implicit car body f(x,y,z)<0 into a mesh (surface nets), then slides every vertex exactly onto the surface.
export function meshShell(f, min, max, res) {
  const nx = Math.ceil((max[0] - min[0]) / res) + 1, ny = Math.ceil((max[1] - min[1]) / res) + 1, nz = Math.ceil((max[2] - min[2]) / res) + 1;
  const v = new Float32Array(nx * ny * nz); let k = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) v[k++] = f(min[0] + x * res, min[1] + y * res, min[2] + z * res);
  const P = [], I = [], map = new Int32Array(nx * ny * nz).fill(-1), X = 1, Y = nx, Z = nx * ny;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const c = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const o = x + y * Y + z * Z; let s = 0;
    for (let i = 0; i < 8; i++) { c[i] = v[o + (i & 1) * X + (i >> 1 & 1) * Y + (i >> 2 & 1) * Z]; if (c[i] < 0) s |= 1 << i; }
    if (s === 0 || s === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; pz += (a >> 2 & 1) + ((b >> 2 & 1) - (a >> 2 & 1)) * t; n++; }
    map[o] = P.length / 3; P.push(min[0] + (x + px / n) * res, min[1] + (y + py / n) * res, min[2] + (z + pz / n) * res);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = x + y * Y + z * Z, a = v[o] < 0; const q = (A, B) => { const i = map[o], j = map[o - A], l = map[o - A - B], m = map[o - B]; a ? I.push(i, j, l, i, l, m) : I.push(i, l, j, i, m, l); };
    if (a !== v[o + X] < 0) q(Y, Z); if (a !== v[o + Y] < 0) q(Z, X); if (a !== v[o + Z] < 0) q(X, Y);
  }
  const N = new Float32Array(P.length), e = .004;
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i], y = P[i + 1], z = P[i + 2], gx, gy, gz;
    for (let it = 0; it < 3; it++) {
      gx = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e); gy = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e); gz = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e);
      const g2 = gx * gx + gy * gy + gz * gz || 1, d = Math.max(-res * .6, Math.min(res * .6, f(x, y, z) / Math.sqrt(g2))) / Math.sqrt(g2);
      if (it < 2) { x -= gx * d; y -= gy * d; z -= gz * d; }
    }
    const l = Math.hypot(gx, gy, gz) || 1; P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = gx / l; N[i + 1] = gy / l; N[i + 2] = gz / l;
  }
  const g = new THREE.BufferGeometry(), nv = P.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  const col = new Float32Array(nv * 3).fill(1), inf = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { inf[i * 3] = 1; inf[i * 3 + 1] = 1; inf[i * 3 + 2] = 2; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('info', new THREE.BufferAttribute(inf, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
  g.setIndex(I); g.computeBoundingSphere(); return g;
}
