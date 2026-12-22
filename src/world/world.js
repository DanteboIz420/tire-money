import { Q } from '../gfx/quality.js';
import * as THREE from 'three';
import { Builder, MAT, newId } from '../gfx/builder.js';
import { toon, groundMat, waterMat } from '../gfx/toon.js';
import { U } from '../gfx/globals.js';
import { Field, MAP, RB, ROADS, YARD, slab } from './layout.js';
import * as P from './props.js';
import { person } from '../car/parts.js';
import { Car } from '../car/cars.js';
import { rng, TAU, lerp, clamp, hex } from '../util.js';

const CH = 80; // chunk size, metres
export class World {
  constructor(pipe) {
    this.pipe = pipe; this.F = new Field(); this.chunks = new Map(); this.leaf = new Map(); this.circles = []; this.boxes = []; this.people = []; this.R = rng(2024); this.paint = new Builder(); this.paint.lw = 0; this.texts = [];
    this.ground(); this.landmarks(); this.city(); this.street(); this.markings(); this.yard(); this.shore(); this.finish();
  }
  at(x, z, set = this.chunks) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let b = set.get(k); if (!b) set.set(k, b = new Builder()); return b; }
  circle(x, z, r, h = 9) { this.circles.push({ x, z, r, h }); }
  obb(x, z, w, d, ry, h = 9) { this.boxes.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), h, r: Math.hypot(w, d) / 2 }); }

  ground() {
    const F = this.F, g = new Builder(); g.lw = 0;
    slab(g, F.trace((r, l) => l), 0, -2.4, 0xffffff, 0, { id: 3 }); this.pipe.scene.add(new THREE.Mesh(g.mesh(), groundMat()));
    const q = new Builder(); slab(q, F.trace((r, l) => l + .02), -.01, -2.6, 0xffffff, 0, { wall: 0xb5aca4, wallMat: MAT.STONE, id: 4 });
    // raised pavement everywhere that is not road
    const inRb = (x, z) => RB.some(c => Math.hypot(x - c.x, z - c.z) < c.ri + 1.5), isle = (r, l, x, z) => inRb(x, z) ? 9 : Math.max(-r, l + .15);
    slab(q, F.trace(isle), .15, 0, 0xc2bab4, MAT.TILE, { wall: 0xe0d8ce, id: 5, lw: 1 });
    // lawns behind the pavement
    const lawn = (r, l, x, z) => inRb(x, z) ? 9 : Math.max(5.2 - r + Math.sin(x * .13) * .8 + Math.cos(z * .11) * .8, l + 4.2); slab(q, F.trace(lawn), .24, .1, 0x8fae52, MAT.GRASS, { wall: 0xd9d1c6, id: 6, lw: 1 });
    this.base = q;
    // roundabout islands: striped kerb, hatched apron, planted middle
    const ring = (b, c, r0, r1, y, col, mat, id, seg = 72) => { const A = [], N = [], T = [], I = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = Math.cos(a), z = Math.sin(a); A.push(c.x + x * r0, y, c.z + z * r0, c.x + x * r1, y, c.z + z * r1); N.push(0, 1, 0, 0, 1, 0); T.push(a * r1, 0, a * r1, 1); if (i < seg) { const k = i * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); } } b.raw(A, N, T, I, col, mat, id, 1); };
    const wall = (b, c, r, y0, y1, col, mat, id, seg = 72) => { const A = [], N = [], T = [], I = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = Math.cos(a), z = Math.sin(a); A.push(c.x + x * r, y0, c.z + z * r, c.x + x * r, y1, c.z + z * r); N.push(x, 0, z, x, 0, z); T.push(a * r, y0, a * r, y1); if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } } b.raw(A, N, T, I, col, mat, id, 1); };
    RB.forEach((c, i) => { const hatch = [0xb4567a, 0x3f7f96, 0xd98b3f][i]; wall(q, c, c.ri, 0, .13, 0xffffff, MAT.KERB, 7); ring(q, c, c.ri - .55, c.ri, .13, 0xffffff, MAT.KERB, 7); ring(q, c, c.ri - 3.2, c.ri - .55, .131, hatch, MAT.HATCH, 8); wall(q, c, c.ri - 3.2, .13, .55, 0xe0d8ce, MAT.STONE, 9); ring(q, c, c.ri - 3.55, c.ri - 3.2, .55, 0xece4d8, 0, 9); ring(q, c, 0, c.ri - 3.55, .50, i === 0 ? 0xc9c0b8 : 0x8fae52, i === 0 ? MAT.PLAZA : MAT.GRASS, 10); });
    // water
    const w = new Builder(); w.raw([-900, -1.75, -900, -900, -1.75, 900, 900, -1.75, 900, 900, -1.75, -900], Array(4).fill([0, 1, 0]).flat(), null, [0, 1, 2, 0, 2, 3], 0xffffff, 0, 5, 0); const wm = new THREE.Mesh(w.mesh(), waterMat()); wm.frustumCulled = false; this.pipe.scene.add(wm);
  }

  landmarks() {
    const R = this.R, [A, B, C] = RB; const pinks = [0xf29ab6, 0xf6b3c6, 0xee86a8];
    this.flames = [P.rostral(this.at(A.x, A.z), A.x, A.z)]; this.circle(A.x, A.z, 6.2, 18); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; P.tree(this.at(0, 0, this.leaf), A.x + Math.cos(a) * 7.6, .5, A.z + Math.sin(a) * 7.6, .52, 0x5d8a4d, R, 'cypress'); }
    // cherry tree island
    this.blossom = new THREE.Vector3(B.x, 5, B.z); P.tree(this.at(B.x, B.z, this.leaf), B.x, .5, B.z, 1.75, pinks[0], R); P.tree(this.at(B.x, B.z, this.leaf), B.x - 3.6, .5, B.z + 2.6, .95, pinks[1], R); P.tree(this.at(B.x, B.z, this.leaf), B.x + 3.4, .5, B.z - 2.8, .9, pinks[2], R); this.circle(B.x, B.z, 1.3); this.circle(B.x - 3.6, B.z + 2.6, .7); this.circle(B.x + 3.4, B.z - 2.8, .7);
    this.flag = P.tyreTotem(this.at(C.x, C.z), C.x, C.z); this.circle(C.x, C.z, 4.4, 6);
    this.keep = []; const spot = (x, z, r) => this.keep.push([x, z, r]);
    P.exchange(this.at(-40, -38), -38, -39, .74); this.obb(-38, -39, 38, 20, .74, 14); spot(-38, -39, 23);
    P.gasStation(this.at(84, 18), 92, 26, 1.35); this.obb(82.8, 28, 5.4, 14.4, 1.35 + Math.PI / 2 * 0, 4); spot(90, 26, 15); for (const u of [-5, 5]) { const c = Math.cos(1.35), s = Math.sin(1.35); this.obb(92 + u * c, 26 - u * s, 1.2, 5, 1.35, 3); }
    P.tyreShop(this.at(-26, 78), -28, 80, 0); this.obb(-28, 80, 19, 11, 0, 6); this.obb(-39.2, 86.6, 3.6, 3, 0, 2); spot(-28, 80, 14);
    P.lighthouse(this.at(-60, 104), -66, 104); this.circle(-66, 104, 4.7, 16); spot(-66, 104, 9);
    P.crane(this.at(-146, 30), -138, 34, 0); for (const u of [-6, 6]) for (const v of [-5, 5]) this.obb(-138 + u, 34 + v, 1.4, 2.4, 0, 16);
    const bt = this.at(-60, 50, this.chunks); for (const [x, z, r, s, c, l] of [[-46, 48, .5, 1.1, 0x2f5d7c, 0xe8e0d0], [-36, 57, 2.4, .9, 0xc4473d, 0], [-54, 60, 1.2, .8, 0xe5a93b, 0], [-90, 112, 1.5, 1.2, 0x2f7d63, 0xd8463c], [158, 40, .3, 1.3, 0x2f5d7c, 0xe8e0d0], [20, 132, 1.8, 1.3, 0xc4473d, 0xe8e0d0], [-20, 128, 1.4, 1, 0xf1ebdf, 0], [-162, -20, .2, 1.4, 0x2f5d7c, 0]]) P.boat(bt, x, z, r, s, c, l);
  }

  // Lines the streets with buildings that face the road. Lots between the camera and the road stay low, so the car is rarely hidden.
  city() {
    const F = this.F, R = this.R, put = [], ok = (x, z, w, d, ry, m) => {
      const c = Math.cos(ry), s = Math.sin(ry); for (const u of [-1, -.33, .33, 1]) for (const v of [-1, 0, 1]) { const px = x + u * w / 2 * c + v * d / 2 * s, pz = z - u * w / 2 * s + v * d / 2 * c; if (F.r(px, pz) < 3.4 || F.l(px, pz) > -3.0) return false; }
      const r = Math.hypot(w, d) / 2; for (const k of this.keep) if (Math.hypot(x - k[0], z - k[1]) < k[2] + r * .8) return false;
      for (const q of put) { if (sep(q, { x, z, w: w + m, d: d + m, c, s })) continue; return false; } return true;
    };
    const sep = (a, b) => { const ax = [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]], dx = b.x - a.x, dz = b.z - a.z; for (const [x, z] of ax) { const e = q => Math.abs(q.c * x - q.s * z) * q.w / 2 + Math.abs(q.s * x + q.c * z) * q.d / 2; if (Math.abs(dx * x + dz * z) > e(a) + e(b)) return true; } return false; };
    const cam = [.57, .82];
    ROADS.forEach((rd, ri) => { const p = rd.p; let acc = 0; for (let i = 0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz); acc += l; if (acc < 3) continue; acc = 0; for (const q of [-1, 1]) {
      const nx = -dz / l * q, nz = dx / l * q; for (let t = 0; t < 3; t++) {
        const front = nx * cam[0] + nz * cam[1] > .15, w = R.range(8, 13), d = R.range(8, 11), off = rd.w + 4.6 + d / 2, x = p[i][0] + nx * off, z = p[i][1] + nz * off; if (RB.some(c => Math.hypot(x - c.x, z - c.z) < c.ro + 9) || Math.abs(x - YARD.x) < 44 && Math.abs(z - YARD.z) < 50) continue;
        if (z > 96 || (x > 20 && x < 105 && z > -8 && z < 30 && R() < .5)) continue; // keep the promenade and the pond park open
        const ry = Math.atan2(-nx, -nz); if (!ok(x, z, w, d, ry, .7)) continue; const floors = front ? R.int(1, 2) : R.pick([2, 3, 3, 4, 5]), style = floors === 1 ? R.pick(['shop', 'shop', 'ware']) : R.pick(['town', 'town', 'modern', floors === 2 ? 'shop' : 'town']);
        const o = { x, z, ry, w, d, floors, style, wall: style === 'ware' ? R.pick([0x6f8fa3, 0xb5554a, 0x8a9a86]) : R.pick(P.PAL.walls), roof: R.pick(P.PAL.roofs) }; put.push({ x, z, w, d, c: Math.cos(ry), s: Math.sin(ry) }); P.building(this.at(x, z), o, R); this.obb(x, z, w, d, ry, 3 + floors * 3.2); break;
      } } } });
    this.lots = put;
    // second row fills the deeper blocks
    for (let i = 0; i < 420; i++) { const x = R.range(-140, 140), z = R.range(-112, 88), r = F.r(x, z); if (r < 16 || F.l(x, z) > -9 || (x > 40 && x < 105 && z > 5 && z < 48)) continue; const g = F.grad(F.road, x, z), ry = Math.atan2(-g[0], -g[1]), w = R.range(8, 12), d = R.range(8, 10); if (!ok(x, z, w, d, ry, 1.5)) continue; const fl = R.pick([1, 2, 3, 4]); put.push({ x, z, w, d, c: Math.cos(ry), s: Math.sin(ry) }); P.building(this.at(x, z), { x, z, ry, w, d, floors: fl, style: fl === 1 ? 'ware' : R.pick(['town', 'modern']), wall: R.pick(P.PAL.walls), roof: R.pick(P.PAL.roofs) }, R); this.obb(x, z, w, d, ry, 12); }
  }
  free(x, z, r) { for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false; for (const b of this.boxes) { const dx = x - b.x, dz = z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c; if (Math.abs(u) < b.hw + r && Math.abs(v) < b.hd + r) return false; } return true; }

  street() {
    const F = this.F, R = this.R; this.lamps = [];
    const kerb = F.trace((r, l) => 1.7 - r, .2).filter(l => l.p.length > 20); // a line 1.7 m behind every kerb
    for (const L of kerb) { let acc = 0, n = 0; const p = L.p; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += l; if (acc < 9.5) continue; acc = 0; n++; const [x, z] = b; if (F.l(x, z) > -3 || RB.some(c => Math.hypot(x - c.x, z - c.z) < c.ri + 4)) continue; const g = F.grad(F.road, x, z), yd = Math.abs(x - YARD.x) < 42 && Math.abs(z - YARD.z) < 50;
      if (n % 3 === 0) { if (!this.free(x, z, .5)) continue; P.lamp(this.at(x, z), x, .15, z, Math.atan2(-g[0], -g[1])); this.circle(x, z, .22, 6); this.lamps.push([x - g[0] * 1.4, z - g[1] * 1.4]); }
      else if (!yd && R() < .62) { const tx = x + g[0] * .5, tz = z + g[1] * .5; if (!this.free(tx, tz, 1.4)) continue; const pk = Math.hypot(tx - RB[1].x, tz - RB[1].z) < 52 && R() < .7; P.tree(this.at(tx, tz, this.leaf), tx, .15, tz, R.range(.72, .95), pk ? R.pick([0xf29ab6, 0xf6b3c6]) : R.pick([0x8fae3f, 0x7f9f3c, 0xa9b444, 0x6f9447]), R); this.at(tx, tz).box(tx, .14, tz, 1.5, .06, 1.5, 0x6b5146, 0, { lw: 1 }); this.circle(tx, tz, .3, 4); }
      else if (R() < .5 && this.free(x, z, .8)) { const b = this.at(x, z), ry = Math.atan2(-g[0], -g[1]), k = R(); if (k < .45) { b.push(x, .15, z, ry); b.box(0, .38, 0, 1.8, .07, .5, 0xa9744c, MAT.WOOD); b.box(0, .5, -.26, 1.8, .42, .06, 0xa9744c, MAT.WOOD); for (const q of [-.7, .7]) b.box(q, 0, 0, .08, .4, .46, 0x2b2c36); b.pop(); this.obb(x, z, 1.8, .6, ry, 1); } else if (k < .7) { b.cyl(x, .15, z, .28, .32, .8, 0x3f6f62, 0, { seg: 12 }); b.cyl(x, .95, z, .35, .3, .1, 0x2f5a50, 0, { seg: 12 }); this.circle(x, z, .34, 1); } else { b.push(x, .15, z, ry); b.box(0, 0, 0, .95, 1.85, .8, R.pick([0xd8463c, 0x3f7fa8, 0xf1ebdf]), 0, { lw: 2 }); b.box(0, .75, .41, .74, .95, .02, 0x9cc3d6, MAT.GLASS); b.box(0, .2, .41, .7, .3, .03, 0x2b2c36); b.pop(); this.obb(x, z, .95, .8, ry, 2); } }
    } }
    // park and hillside trees
    for (let i = 0; i < 1500; i++) { const x = R.range(-148, 150), z = R.range(-116, 116), r = F.r(x, z), l = F.l(x, z); if (r < 6.5 || l > -5.2 || !this.free(x, z, 2.6)) continue; if (this.keep.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] * .86)) continue; const pk = Math.hypot(x - RB[1].x, z - RB[1].z) < 60 && R() < .55; P.tree(this.at(x, z, this.leaf), x, .2, z, R.range(.8, 1.25), pk ? R.pick([0xf29ab6, 0xf6b3c6, 0xee86a8]) : R.pick([0x8fae3f, 0x6f9447, 0x5d8a4d, 0xb5a83e, 0xd08a3c]), R, R() < .14 ? 'cypress' : 'round'); this.circle(x, z, .4, 4); }
    // spectators around the roundabouts, phones out
    const crew = [0x2f3550, 0xd8463c, 0xf1ebdf, 0x2f7f86, 0xe5a93b, 0x3b3b44, 0x8b6fb0, 0x6b8f5a], skin = [0xc98d6b, 0xe3b08c, 0x8d5a3f, 0xf0c5a2], hair = [0x201a1c, 0x4a2f22, 0x8a6a3a, 0x111114];
    for (const c of RB) for (let i = 0; i < 90 && c.n !== 11; i++) { const a = R() * TAU; let d = c.ro + .5; const ux = Math.cos(a), uz = Math.sin(a); while (d < c.ro + 9 && F.r(c.x + ux * d, c.z + uz * d) < 1.0) d += .3; const x = c.x + ux * (d + R() * 1.4), z = c.z + uz * (d + R() * 1.4), r = F.r(x, z); if (r < .7 || r > 3.4 || !this.free(x, z, .7) || F.l(x, z) > -2) continue; c.n = (c.n || 0) + 1; const pose = R.pick(['phone', 'phone', 'phone', 'cheer', 'call', 'stand']); person(this.at(x, z), { x, y: .15, z, ry: Math.atan2(c.x - x, c.z - z) + R.range(-.3, .3), pose, top: R.pick(crew), legs: R.pick([0x39414f, 0x2b2c36, 0x8a7a63, 0x51607a]), skin: R.pick(skin), hair: R.pick(hair), cap: R() < .3 ? R.pick(crew) : null, s: 1.06 }); this.circle(x, z, .32, 1.8); this.people.push(new THREE.Vector3(x, 2.1, z)); }
  }

  // flat paint helpers. kind 1 = worn line paint, 2 = broad colour field
  strip(pts, w, off, col, kind = 1, y = .012) { const A = [], N = [], T = [], I = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (const q of [-1, 1]) { A.push(p[0] + nx * (off + q * w / 2), y, p[1] + nz * (off + q * w / 2)); N.push(0, 1, 0); T.push(0, 0); } if (i < pts.length - 1) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } }); this.poly3(A, N, T, I, col, kind); }
  poly3(A, N, T, I, col, kind) { const J = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], n = (A[b + 2] - A[a + 2]) * (A[c] - A[a]) - (A[b] - A[a]) * (A[c + 2] - A[a + 2]); n > 0 ? J.push(I[i], I[i + 1], I[i + 2]) : J.push(I[i], I[i + 2], I[i + 1]); } this.paint.raw(A, N, T, J, col, kind, 3, 0); }
  poly(P2, col, kind = 1, x = 0, z = 0, ry = 0, s = 1, y = .012) { const c = Math.cos(ry), n = Math.sin(ry), V = P2.map(p => new THREE.Vector2(...p)), f = THREE.ShapeUtils.triangulateShape(V, []), A = [], N = [], T = []; P2.forEach(p => { A.push(x + (p[0] * c + p[1] * n) * s, y, z + (-p[0] * n + p[1] * c) * s); N.push(0, 1, 0); T.push(0, 0); }); this.poly3(A, N, T, f.flat(), col, kind); }
  arc(c, r, a0, a1, w, col, kind = 1, y = .012) { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / 1.2)), p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]); } this.strip(p, w, 0, col, kind, y); }
  text(str, x, z, ry, w, h, col = 0xf2ece0, font = 900) { this.texts.push({ str, x, z, ry, w, h, col, font }); }

  markings() {
    const W = 0xf3ede1, F = this.F, Y = 0xf0b43a; const ARROW = [[-.16, -2.2], [.16, -2.2], [.16, .5], [.62, .5], [0, 2.2], [-.62, .5], [-.16, .5]];
    ROADS.forEach((rd, ri) => { const p = rd.p; let s = 0, on = false, cur = []; const free = (x, z) => RB.every(c => Math.hypot(x - c.x, z - c.z) > c.ro + 11) && F.r(x, z) < -rd.w + 1.2 && !(Math.abs(x - YARD.x) < 40 && Math.abs(z - YARD.z) < 48);
      const fine = []; for (let i = 0; i < p.length - 1; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), n = Math.max(1, Math.round(l / .8)); for (let k = 0; k < n; k++) fine.push([lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n)]); }
      if (ri === 1) { let run = []; for (const q of fine) { if (free(...q)) run.push(q); else { if (run.length > 4) for (const o of [-.2, .2]) this.strip(run, .16, o, Y); run = []; } } }
      else { let run = []; fine.forEach((q, i) => { const k = (i % 9) < 5 && free(...q); if (k) run.push(q); if (!k || i === fine.length - 1) { if (run.length > 2) this.strip(run, .17, 0, W); run = []; } }); }
      let cnt = 0; fine.forEach((q, i) => { if (i % 38 !== 19 || !free(...q)) return; const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], ry = Math.atan2(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]), nz = b[0] - a[0], l = Math.hypot(nx, nz) || 1, o = rd.w * .5; this.poly(ARROW, W, 1, q[0] - nx / l * o, q[1] - nz / l * o, ry); this.poly(ARROW, W, 1, q[0] + nx / l * o, q[1] + nz / l * o, ry + Math.PI); if (cnt++ % 2 === 0) { const t = ['SLOW', 'KEEP LEFT', 'SIDEWAYS', 'NO GRIP', '止まれ', 'SEND IT'][(ri * 2 + cnt) % 6]; const e = fine[Math.min(fine.length - 1, i + 9)]; this.text(t, e[0] - nx / l * o, e[1] - nz / l * o, ry, 4.6, t.length < 5 ? 3.0 : 2.0); } });
    });
    // crossings and give-way teeth at every roundabout arm, found by walking a circle just outside it
    RB.forEach((c, k) => { const r = c.ro + 5.5; let st = null; const N = 360; const arms = []; for (let i = 0; i <= N * 1.5; i++) { const a = i / N * TAU, on = F.r(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) < -1; if (on && st === null && i > 0) st = a; if (!on && st !== null) { if (a < TAU * 1.25 && a - st < 1.2) arms.push([st, a]); st = null; } } const seen = []; for (const [a0, a1] of arms) { const m = (a0 + a1) / 2; if (seen.some(q => Math.abs(((m - q + Math.PI * 3) % TAU) - Math.PI) < .1)) continue; seen.push(m); const n = Math.max(4, Math.round((a1 - a0) * r / 1.25)); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + .5) / n); this.poly([[-.3, -1.7], [.3, -1.7], [.3, 1.7], [-.3, 1.7]], W, 1, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, Math.PI / 2 - m); } const n2 = Math.round((a1 - a0) * (c.ro + 1) / 1.1); for (let i = 0; i < n2 / 2; i++) { const a = lerp(a0, a1, (i + .5) / n2); this.poly([[-.34, .55], [.34, .55], [0, -.55]], W, 1, c.x + Math.cos(a) * (c.ro + 1.2), c.z + Math.sin(a) * (c.ro + 1.2), Math.PI / 2 - a); } }
      // lanes round the circle
      const rm = (c.ri + c.ro) / 2, dn = Math.round(rm * TAU / 5.2); for (let i = 0; i < dn; i++) this.arc(c, rm, i / dn * TAU, (i + .55) / dn * TAU, .17, W); this.arc(c, c.ri + .75, 0, TAU, .15, W);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .5 + k; for (const rr of [(c.ri + rm) / 2, (rm + c.ro) / 2]) this.poly(ARROW, W, 1, c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr, -a, .95); }
    });
    this.arc(RB[0], RB[0].ro - 3.3, 0, TAU, 2.5, 0x2f6f8c, 2, .006); this.arc(RB[2], RB[2].ro - 2.8, 0, TAU, 2.0, 0xd98b3f, 2, .006); this.arc(RB[1], RB[1].ro - 3.0, 0, TAU, 2.2, 0xc55f86, 2, .006);
    this.text('KEEP LEFT', 0, 23.8, Math.PI, 9, 2.4); this.text('SIDEWAYS ONLY', RB[2].x, RB[2].z + 19.4, Math.PI, 11, 2.2);
  }

  yard() { // open skid pad: big graphic paint, stacked containers around the rim
    const Y = YARD, R = this.R, W = 0xf3ede1, cols = [0x2f6fae, 0xc9423c, 0xe0a63a, 0x6d7f8c, 0x2f8f86, 0xd9d4c8, 0x7a5a8f, 0xd9722f];
    for (let i = -2; i <= 2; i++) this.strip([[Y.x - 33 + i * 16, Y.z + 41], [Y.x + 1 + i * 16, Y.z - 41]].map(p => [clamp(p[0], Y.x - 33, Y.x + 33), p[1]]), 5.2, 0, i & 1 ? 0x2f6f8c : 0x336078, 2, .005);
    for (let i = 0; i < 5; i++) this.poly([[-7, -1.6], [0, 1.6], [7, -1.6], [7, .4], [0, 3.6], [-7, .4]], W, 2, Y.x - 4, Y.z - 18 + i * 6.2, .35, 1, .010);
    for (let i = 0; i < 9; i++) this.strip([[Y.x + 20, Y.z + 38 - i * 3.1], [Y.x + 27, Y.z + 38 - i * 3.1]], .16, 0, W);
    this.arc({ x: Y.x - 2, z: Y.z + 6 }, 17, 0, TAU, .35, W); this.arc({ x: Y.x - 2, z: Y.z + 6 }, 9, 0, TAU, .35, W); this.text('TIRE MONEY', Y.x - 3, Y.z + 33, Math.PI, 26, 6);
    const add = (x, z, ry, n, L = 12.2) => { const b = this.at(x, z); for (let i = 0; i < n; i++) P.container(b, x + (i ? R.range(-.12, .12) : 0), .02 + i * 2.62, z, ry + (i ? R.range(-.012, .012) : 0), hex(R.pick(cols)), L); this.obb(x, z, 2.5, L, ry, n * 2.6); };
    for (let i = 0; i < 9; i++) add(Y.x - 29 + i * 2.62, Y.z - 38, 0, R.int(2, 4)); for (let i = 0; i < 3; i++) add(Y.x - 20 + i * 12.8, Y.z - 45.5, Math.PI / 2, R.int(2, 3)); for (let i = 0; i < 4; i++) add(Y.x + 6 + i * 2.7, Y.z - 38, 0, R.int(1, 3));
    add(Y.x - 38.6, Y.z - 20, 0, 3); add(Y.x - 41.3, Y.z - 20, 0, 2); add(Y.x - 38.6, Y.z - 6, 0, 1); add(Y.x - 30, Y.z + 47, Math.PI / 2, 1); add(Y.x - 17, Y.z + 47.4, Math.PI / 2, 1);
    this.clip = 1;
  }

  shore() { // rail along the quay
    const F = this.F, L = F.trace((r, l) => l + 1.0, .12), b = this.base; for (const { p } of L) { const n = p.length; const band = (y0, y1, t, col) => { const A = [], N = [], I = []; for (let i = 0; i <= n; i++) { const a = p[(i - 1 + n) % n], c = p[i % n], d = p[(i + 1) % n], ex = d[0] - a[0], ez = d[1] - a[1], l = Math.hypot(ex, ez) || 1, nx = ez / l, nz = -ex / l; const o = c[0] + nx * t, q = c[1] + nz * t, u = c[0] - nx * t, v = c[1] - nz * t; A.push(o, y0, q, o, y1, q, o, y1, q, u, y1, v, u, y1, v, u, y0, v); N.push(nx, 0, nz, nx, 0, nz, 0, 1, 0, 0, 1, 0, -nx, 0, -nz, -nx, 0, -nz); if (i < n) { const k = i * 6; for (const e of [0, 2, 4]) I.push(k + e, k + e + 6, k + e + 7, k + e, k + e + 7, k + e + 1); } } b.raw(A, N, null, I, col, 0, 12, 1.4); };
      band(.78, .98, .05, 0xf1ebdf); band(.42, .60, .05, 0xd8463c); let acc = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); acc += l; if (acc > 2.6) { acc = 0; b.box(c[0], .12, c[1], .16, .92, .16, 0xf1ebdf, 0, { id: 13, lw: 1 }); } } }
  }

  finish() {
    const { pipe, F } = this, mat = this.mat = toon(), lm = toon({ sway: true }); const add = (b, m) => { const g = b.mesh(), o = new THREE.Mesh(g, m); o.layers.enable(1); o.matrixAutoUpdate = false; pipe.scene.add(o); this.tris = (this.tris || 0) + g.index.count / 3; return o; };
    add(this.base, mat); for (const b of this.chunks.values()) add(b, mat); for (const b of this.leaf.values()) add(b, lm);
    const pm = new THREE.Mesh(this.paint.mesh(), groundMat()); pm.renderOrder = 1; pm.material.polygonOffset = true; pm.material.polygonOffsetFactor = -1; pm.material.polygonOffsetUnits = -2; pipe.scene.add(pm);
    // road lettering, one canvas atlas
    const n = this.texts.length, cols = 4, rows = Math.ceil(n / cols), cw = 512, chh = 192, cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * chh; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const tb = new Builder();
    this.texts.forEach((t, i) => { const c = i % cols, r = i / cols | 0; g.save(); g.translate(c * cw + cw / 2, r * chh + chh / 2); g.font = `900 150px "Helvetica Neue", "Hiragino Sans", Arial, sans-serif`; const w = g.measureText(t.str).width; g.scale(Math.min(3, (cw - 24) / w), 1.1); g.fillText(t.str, 0, 8); g.restore(); const u0 = c / cols, u1 = (c + 1) / cols, v1 = 1 - r / rows, v0 = 1 - (r + 1) / rows, cs = Math.cos(t.ry), sn = Math.sin(t.ry), A = [], hw = t.w / 2, hh = t.h / 2; for (const [x, z] of [[hw, -hh], [-hw, -hh], [-hw, hh], [hw, hh]]) A.push(t.x + x * cs + z * sn, .014, t.z - x * sn + z * cs); const T = [u0, v0, u1, v0, u1, v1, u0, v1]; tb.raw(A, Array(4).fill([0, 1, 0]).flat(), T, [0, 1, 2, 0, 2, 3], t.col, 1, 3, 0); });
    const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 8; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; const tm = new THREE.Mesh(tb.mesh(), groundMat(tx)); tm.material.side = THREE.DoubleSide; tm.material.polygonOffset = true; tm.material.polygonOffsetFactor = -2; tm.material.polygonOffsetUnits = -4; tm.renderOrder = 2; pipe.scene.add(tm);
    for (const l of this.lamps) F.addLamp(...l); U.uSdf.value = F.texture();
    // parked cars
    this.parked = []; const R = rng(5), spots = [[82, 34, 1.2], [YARD.x + 23.5, YARD.z + 36.4, Math.PI / 2], [YARD.x + 23.5, YARD.z + 30.2, -Math.PI / 2], [YARD.x + 23.5, YARD.z + 24, Math.PI / 2], [-17, 88.5, .2], [-33.6, 88.2, 0]]; spots.forEach(([x, z, ry], i) => { const c = new Car(i % 3, 100 + i * 9, { res: Q.parked, paint: 1 + (i * 2 + 1) % 4 }); c.root.position.set(x, F.r(x, z) > 0 ? .15 : 0, z); c.root.rotation.y = ry; c.addTo(pipe); c.sync(); c.root.traverse(o => o.matrixAutoUpdate = false); this.parked.push(c); this.obb(x, z, 2.0, 4.5, ry, 1.2); });
    // spatial buckets for collisions
    this.grid = new Map(); const G = 12, put = (o, r) => { for (let i = Math.floor((o.x - r) / G); i <= Math.floor((o.x + r) / G); i++) for (let j = Math.floor((o.z - r) / G); j <= Math.floor((o.z + r) / G); j++) { const k = i + ',' + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(o); } }; this.circles.forEach(c => put(c, c.r + 1)); this.boxes.forEach(b => put(b, b.r + 1));
  }
  height(x, z) { const r = this.F.r(x, z); return r > 0 ? .15 * clamp(r / .25 + .4) : 0; }

  // Tests three discs along the car against walls, trunks and the quay rail. Returns the hardest hit speed.
  collide(p) {
    let hit = 0; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), R = .92;
    for (const o of [1.35, 0, -1.3]) {
      const x = p.x + s * o, z = p.z + c * o, near = this.grid.get(Math.floor(x / 12) + ',' + Math.floor(z / 12)); 
      if (near) for (const q of near) {
        if (q.hw === undefined) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = q.r + R; if (d < m && d > .001) hit = Math.max(hit, p.impulse(dx / d, dz / d, m - d, x - dx / d * R, z - dz / d * R)); }
        else { const dx = x - q.x, dz = z - q.z, u = dx * q.c - dz * q.s, v = dx * q.s + dz * q.c, cu = clamp(u, -q.hw, q.hw), cv = clamp(v, -q.hd, q.hd); let eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev); if (d < R) { let dep; if (d < 1e-4) { const a = q.hw - Math.abs(u), b = q.hd - Math.abs(v); if (a < b) { eu = Math.sign(u); ev = 0; dep = a + R; } else { eu = 0; ev = Math.sign(v); dep = b + R; } } else { eu /= d; ev /= d; dep = R - d; } const nx = eu * q.c + ev * q.s, nz = -eu * q.s + ev * q.c; hit = Math.max(hit, p.impulse(nx, nz, dep, x - nx * R, z - nz * R)); } }
      }
      const l = this.F.l(x, z) + 1.0 + R; if (l > 0) { const g = this.F.grad(this.F.land, x, z); hit = Math.max(hit, p.impulse(-g[0], -g[1], Math.min(l, 1), x + g[0] * R, z + g[1] * R)); }
    }
    return hit;
  }
}
