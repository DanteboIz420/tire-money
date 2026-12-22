import * as THREE from 'three';
import { hex } from '../util.js';
import { MAT } from './toon.js';
import { Q } from './quality.js';
const round = n => n > 8 ? Math.max(8, Math.round(n * Q.seg)) : n; // fewer sides on round things in the lighter modes

// Accumulates many coloured shapes into one buffer. Each shape gets its own id, which is what the ink pass draws lines between.
let NEXT = 11;
export const newId = () => (NEXT = (NEXT + 37) % 241) + 6;

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.u = []; this.x = []; this.m = new THREE.Matrix4(); this.stack = []; this.id = null; this.lw = 1; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, sc)); return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  // verts: flat positions, normals, uvs, indices
  raw(P, N, UV, I, col, mat = 0, id = null, lw = null) {
    const c = typeof col === 'number' ? hex(col) : col, base = this.p.length / 3, e = this.m.elements;
    const nm = new THREE.Matrix3().getNormalMatrix(this.m).elements; id = id ?? this.id ?? newId(); lw = lw ?? this.lw;
    const flip = this.m.determinant() < 0;
    for (let k = 0; k < P.length; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2];
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = N[k], b = N[k + 1], d = N[k + 2]; let nx = nm[0] * a + nm[3] * b + nm[6] * d, ny = nm[1] * a + nm[4] * b + nm[7] * d, nz = nm[2] * a + nm[5] * b + nm[8] * d; const l = Math.hypot(nx, ny, nz) || 1;
      this.n.push(nx / l, ny / l, nz / l); this.c.push(c[0], c[1], c[2]); this.i.push(id, mat, lw);
      const w = k / 3 * 2; this.u.push(UV ? UV[w] : 0, UV ? UV[w + 1] : 0);
    }
    for (let k = 0; k < I.length; k += 3) flip ? this.x.push(base + I[k], base + I[k + 2], base + I[k + 1]) : this.x.push(base + I[k], base + I[k + 1], base + I[k + 2]);
    return this;
  }
  geo(g, col, mat = 0, id = null, lw = null) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : null;
    const I = g.index ? g.index.array : [...Array(p.length / 3).keys()];
    return this.raw(p, n, u, I, col, mat, id, lw);
  }
  // axis-aligned box centred on x/z, sitting on y. uv is in metres, so patterns keep their scale.
  box(x, y, z, w, h, d, col, mat = 0, { ry = 0, top = null, topMat = null, id = null, lw = null, taper = 0, bottom = false } = {}) {
    const a = w / 2, b = d / 2, A = a - taper, B = b - taper; id = id ?? this.id ?? newId();
    this.push(x, y, z, ry);
    const f = (p, n, u, v, c, m) => this.raw(p, [...n, ...n, ...n, ...n], [0, 0, u, 0, u, v, 0, v], [0, 1, 2, 0, 2, 3], c, m, id, lw);
    f([-a, 0, b, a, 0, b, A, h, B, -A, h, B], [0, 0, 1], w, h, col, mat);
    f([a, 0, -b, -a, 0, -b, -A, h, -B, A, h, -B], [0, 0, -1], w, h, col, mat);
    f([a, 0, b, a, 0, -b, A, h, -B, A, h, B], [1, 0, 0], d, h, col, mat);
    f([-a, 0, -b, -a, 0, b, -A, h, B, -A, h, -B], [-1, 0, 0], d, h, col, mat);
    f([-A, h, B, A, h, B, A, h, -B, -A, h, -B], [0, 1, 0], w, d, top ?? col, topMat ?? mat);
    if (bottom) f([-a, 0, -b, a, 0, -b, a, 0, b, -a, 0, b], [0, -1, 0], w, d, col, mat);
    return this.pop();
  }
  cyl(x, y, z, r0, r1, h, col, mat = 0, { seg = 20, cap = true, id = null, lw = null, rx = 0, rz = 0, ry = 0, flat = false } = {}) {
    seg = round(seg); id = id ?? this.id ?? newId(); this.push(x, y, z, ry, rx, rz);
    const P = [], N = [], T = [], I = [], sl = (r0 - r1) / h, l = Math.hypot(1, sl);
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(c * r0, 0, s * r0, c * r1, h, s * r1); N.push(c / l, sl / l, s / l, c / l, sl / l, s / l); const u = i / seg * Math.PI * 2 * Math.max(r0, r1); T.push(u, 0, u, h);
      if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
    if (flat) { for (let i = 0; i < seg; i++) { const a = (i + .5) / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), b = (i + 1) / seg * Math.PI * 2, d = i / seg * Math.PI * 2; this.raw([Math.cos(d) * r0, 0, Math.sin(d) * r0, Math.cos(d) * r1, h, Math.sin(d) * r1, Math.cos(b) * r1, h, Math.sin(b) * r1, Math.cos(b) * r0, 0, Math.sin(b) * r0], [c, sl, s, c, sl, s, c, sl, s, c, sl, s], null, [0, 1, 2, 0, 2, 3], col, mat, id, lw); } }
    else this.raw(P, N, T, I, col, mat, id, lw);
    if (cap) {
      const Q = [0, h, 0], M = [0, 1, 0], J = [], W = [0, 0]; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; Q.push(Math.cos(a) * r1, h, Math.sin(a) * r1); M.push(0, 1, 0); W.push(Math.cos(a) * r1, Math.sin(a) * r1); if (i < seg) J.push(0, i + 2, i + 1); }
      if (r1 > .001) this.raw(Q, M, W, J, col, mat, id, lw);
      const q = [0, 0, 0], mm = [0, -1, 0], j = []; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; q.push(Math.cos(a) * r0, 0, Math.sin(a) * r0); mm.push(0, -1, 0); if (i < seg) j.push(0, i + 1, i + 2); }
      this.raw(q, mm, null, j, col, mat, id, lw);
    }
    return this.pop();
  }
  // tube between two points
  tube(a, b, r, col, mat = 0, { seg = 8, id = null, lw = null, r1 = r } = {}) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize());
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, r, r1, L, col, mat, { seg, id, lw }); return this.pop();
  }
  // revolve [r, y] points around y. Sharp corners come from doubled points.
  lathe(pts, col, mat = 0, { seg = 32, id = null, lw = null, x = 0, y = 0, z = 0, rx = 0, rz = 0, ry = 0, crease = .6 } = {}) {
    seg = round(seg); id = id ?? this.id ?? newId(); this.push(x, y, z, ry, rx, rz);
    for (let j = 0; j < pts.length - 1; j++) {
      const [r0, y0] = pts[j], [r1, y1] = pts[j + 1]; const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
      const n = nrm(pts[j], pts[j + 1]); let a = n, b = n;
      if (j > 0) { const m = nrm(pts[j - 1], pts[j]); if (m[0] * n[0] + m[1] * n[1] > crease) { const s = [m[0] + n[0], m[1] + n[1]], l = Math.hypot(...s); a = [s[0] / l, s[1] / l]; } }
      if (j < pts.length - 2) { const m = nrm(pts[j + 1], pts[j + 2]); if (m[0] * n[0] + m[1] * n[1] > crease) { const s = [m[0] + n[0], m[1] + n[1]], l = Math.hypot(...s); b = [s[0] / l, s[1] / l]; } }
      const P = [], N = [], T = [], I = [];
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); P.push(c * r0, y0, s * r0, c * r1, y1, s * r1); N.push(c * a[0], a[1], s * a[0], c * b[0], b[1], s * b[0]); T.push(t * 3, y0, t * 3, y1); if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
      this.raw(P, N, T, I, Array.isArray(col[0]) ? col[j] : col, mat, id, lw);
    }
    return this.pop();
  }
  sphere(x, y, z, r, col, mat = 0, { seg = 14, id = null, lw = null, s = [1, 1, 1] } = {}) {
    seg = round(seg); this.push(x, y, z, 0, 0, 0, s); this.geo(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .7)), col, mat, id, lw); return this.pop();
  }
  // extrude a 2D polygon [[x,y]..] along z, from z0 to z1
  extrude(poly, z0, z1, col, mat = 0, { id = null, lw = null, holes = [] } = {}) {
    id = id ?? this.id ?? newId(); const v = poly.map(p => new THREE.Vector2(...p)), hs = holes.map(h => h.map(p => new THREE.Vector2(...p)));
    if (THREE.ShapeUtils.isClockWise(v)) v.reverse(); hs.forEach(h => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse(); });
    const f = THREE.ShapeUtils.triangulateShape(v, hs), all = [...v, ...hs.flat()];
    const P = [], N = [], Q = [], M = [], T = []; all.forEach(p => { P.push(p.x, p.y, z1); N.push(0, 0, 1); Q.push(p.x, p.y, z0); M.push(0, 0, -1); T.push(p.x, p.y); });
    this.raw(P, N, T, f.flat(), col, mat, id, lw); this.raw(Q, M, T, f.map(t => [t[0], t[2], t[1]]).flat(), col, mat, id, lw);
    [v, ...hs].forEach(loop => { let u = 0; for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.y - a.y) / l, ny = -(b.x - a.x) / l; this.raw([a.x, a.y, z1, a.x, a.y, z0, b.x, b.y, z0, b.x, b.y, z1], [nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0], [u, z1, u, z0, u + l, z0, u + l, z1], [0, 1, 2, 0, 2, 3], col, mat, id, lw); u += l; } });
    return this;
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('info', new THREE.BufferAttribute(new Float32Array(this.i), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.x), 1)); g.computeBoundingSphere(); return g;
  }
}
export { MAT };
