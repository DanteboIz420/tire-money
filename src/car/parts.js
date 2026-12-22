import * as THREE from 'three';
import { Builder, MAT } from '../gfx/builder.js';
import { TAU } from '../util.js';

const FONT = { // tiny 5x5 stencil letters for tyre sidewalls
  A: '01110 10001 11111 10001 10001', E: '11111 10000 11110 10000 11111', G: '01111 10000 10011 10001 01111', I: '111 010 010 010 111', M: '10001 11011 10101 10001 10001',
  N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000', R: '11110 10001 11110 10010 10001', T: '11111 00100 00100 00100 00100', Y: '10001 01010 00100 00100 00100', ' ': '00 00 00 00 00',
};
function sidewallText(b, text, r, y, angle, h, col) {
  const px = h / 5; let w = 0; const L = [...text].map(c => FONT[c].split(' ')); L.forEach(l => w += l[0].length + 1);
  let a = angle + w * px / r / 2;
  for (const l of L) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < l[0].length; j++) if (l[i][j] === '1') {
      const r1 = r + h / 2 - i * px, r0 = r1 - px * 1.05, a0 = a - j * px / r, a1 = a0 - px * 1.05 / r;
      b.raw([Math.cos(a0) * r0, y, Math.sin(a0) * r0, Math.cos(a0) * r1, y, Math.sin(a0) * r1, Math.cos(a1) * r1, y, Math.sin(a1) * r1, Math.cos(a1) * r0, y, Math.sin(a1) * r0], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], null, [0, 1, 2, 0, 2, 3], col, MAT.FLAT, 90, 0);
    }
    a -= (l[0].length + 1) * px / r;
  }
}

// Wheel spun around +y with its face at +y. Returned as three buffers: always visible, spokes, and the high-speed blur.
export function wheelGeo({ R = .33, w = .27, rim = .235, dish = .07, spokes = 5, style = 'fat', col = 0x9b9182, lip = 0xe3e0da, text = 'NO GRIP' }) {
  const b = new Builder(), h = w / 2, dark = 0x26252b;
  b.lathe([[rim, -h + .01], [R - .03, -h], [R - .004, -h + .03], [R, -h * .34]], dark, MAT.RUBBER, { seg: 44, id: 91, lw: 2 });
  b.lathe([[R, -h * .34], [R - .008, -h * .30], [R - .008, h * .30], [R, h * .34]], 0x2e2d34, MAT.RUBBER, { seg: 44, id: 92, lw: 1 });
  b.lathe([[R, h * .34], [R - .004, h - .03], [R - .03, h], [rim + .012, h - .004], [rim + .004, h - .012]], dark, MAT.RUBBER, { seg: 44, id: 91, lw: 2 });
  for (let k = 0; k < 2; k++) sidewallText(b, text, (rim + R) / 2 + .002, h + .002, k * Math.PI + .4, .036, 0xf4f1ea);
  b.lathe([[rim + .004, h - .012], [rim, h + .004], [rim - .012, h + .002], [rim - .018, h - dish]], lip, MAT.METAL, { seg: 44, id: 93, lw: 1 });
  b.lathe([[rim - .018, h - dish], [rim - .022, -h + .01]], 0x3b3a42, 0, { seg: 30, id: 94, lw: 0 });
  b.lathe([[rim - .02, h - dish - .09], [.0, h - dish - .09]], 0x1b1a20, 0, { seg: 30, id: 95, lw: .4 });
  b.lathe([[rim * .80, h - dish - .06], [rim * .80, h - dish - .045], [.05, h - dish - .045]], 0x8f9095, MAT.METAL, { seg: 30, id: 96, lw: .6 });
  const s = new Builder(), y1 = h - dish + .012, rr = rim - .016;
  s.push(0, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * TAU, c = Math.cos(a), n = Math.sin(a), P = (r, t) => [c * r - n * t, n * r + c * t];
    if (style === 'fat') { const o = rr * .30, m = rr * .16; s.extrude([P(.03, -m), P(rr * .62, -o * .62), P(rr, -o), P(rr, o), P(rr * .62, o * .62), P(.03, m)], y1 - .03, y1, col, MAT.METAL, { id: 100 + i % 2, lw: 1 }); }
    else if (style === 'fork') { // a short stem that splits into two long prongs
      for (const q of [-1, 1]) { const t = rr * .070, e = rr * .285, k = rr * .30; s.extrude([P(.03, q > 0 ? -t * .2 : -t * 1.5), P(k, q * t * .9 - t), P(rr, q * e - t), P(rr, q * e + t), P(k, q * t * .9 + t), P(.03, q > 0 ? t * 1.5 : t * .2)], y1 - .034, y1 - (q > 0 ? 0 : .003), col, MAT.METAL, { id: 100 + (i * 2 + (q > 0 ? 1 : 0)) % 6, lw: .8 }); } }
    else for (const q of [-1, 1]) { const t = rr * .065; s.extrude([P(.02, -t), P(rr, q * rr * .17 - t), P(rr, q * rr * .17 + t), P(.02, t)], y1 - .03, y1 - (q > 0 ? 0 : .004), col, MAT.METAL, { id: 100 + (i * 2 + (q > 0 ? 1 : 0)) % 6, lw: .7 }); }
  }
  s.pop();
  s.cyl(0, y1 - .03, 0, .052, .046, .042, col, MAT.METAL, { seg: 16, id: 110, lw: 1 }); s.cyl(0, y1 + .01, 0, .022, .02, .012, 0xc9a24b, MAT.METAL, { seg: 10, id: 111, lw: .6 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; s.cyl(Math.cos(a) * .036, y1 + .008, Math.sin(a) * .036, .007, .007, .008, 0x222226, 0, { seg: 6, id: 112, lw: 0 }); }
  const f = new Builder(); const c2 = [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255];
  const ring = (a, z, k, id) => f.lathe([[a, y1 - .006], [z, y1 - .006]], c2.map(v => v * k), MAT.FLAT, { seg: 40, id, lw: .5 });
  ring(rr, rr * .82, .80, 101); ring(rr * .82, rr * .55, .62, 102); ring(rr * .55, rr * .30, .74, 103); ring(rr * .3, 0, .95, 104);
  for (let i = 0; i < 3; i++) for (const [q, a0, l] of [[.90, 0, .9], [.68, .8, .7], [.42, 1.5, .6]]) { // drawn speed arcs
    const P = [], N = [], I = [], s0 = i / 3 * TAU + a0; for (let j = 0; j <= 10; j++) { const a = s0 + j / 10 * l, t = .012 * Math.sin(j / 10 * Math.PI) + .001; P.push(Math.cos(a) * (rr * q - t), y1 - .003, Math.sin(a) * (rr * q - t), Math.cos(a) * (rr * q + t), y1 - .003, Math.sin(a) * (rr * q + t)); N.push(0, 1, 0, 0, 1, 0); if (j < 10) { const k = j * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
    f.raw(P, N, null, I, 0xf5efe2, MAT.FLAT, 105, 0);
  }
  return { tyre: b.mesh(), spokes: s.mesh(), blur: f.mesh() };
}

// Brake caliper: sits still behind the spinning spokes, in the same frame as the wheel.
export function caliperGeo({ R, w, dish, col, flip }) {
  const b = new Builder(), y = w / 2 - dish, p = [], r0 = R * .40, r1 = R * .66, a0 = -.55, a1 = .55; for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = 8; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 8; p.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
  b.push(0, 0, 0, flip ? .9 : Math.PI - .9, 0, 0); b.push(0, 0, 0, 0, -Math.PI / 2); b.extrude(p, y - .10, y - .024, col, MAT.PAINT, { id: 113, lw: 1 }); b.pop(); b.pop(); return b.mesh();
}

export function person(b, { x = 0, y = 0, z = 0, ry = 0, skin = 0xc98d6b, top = 0x2f3550, legs = 0x39414f, hair = 0x201a1c, shoe = 0xe9e4da, pose = 'phone', s = 1, cap = null, sit = false } = {}) {
  b.push(x, y, z, ry, 0, 0, s); const id = 150 + ((Math.abs(x * 7 + z * 13) | 0) % 60);
  const o = (k, lw = 1) => ({ id: id + k, lw, seg: 9 });
  if (!sit) for (const q of [-1, 1]) {
    const lx = q * .095, fz = pose === 'lean' && q > 0 ? .10 : q * .03;
    b.tube([lx, .92, 0], [lx * 1.15, .50, fz + .03], .088, legs, 0, { ...o(0), r1: .070 }); b.tube([lx * 1.15, .52, fz + .03], [lx * 1.2, .09, fz], .070, legs, 0, { ...o(0), r1: .058 });
    b.box(lx * 1.25, 0, fz + .045, .10, .10, .27, shoe, 0, o(1));
  }
  b.push(0, .88, 0); b.cyl(0, 0, 0, .165, .205, .36, top, 0, { ...o(2), seg: 12 }); b.cyl(0, .36, 0, .205, .10, .17, top, 0, { ...o(2), seg: 12 }); b.cyl(0, .50, 0, .055, .05, .10, skin, 0, o(3));
  b.sphere(0, .69, .012, .112, skin, 0, { ...o(3), seg: 12, s: [.92, 1.12, 1] }); b.sphere(0, .725, -.018, .122, hair, 0, { ...o(4), seg: 12, s: [.98, 1.02, 1.02] });
  if (cap !== null) { b.sphere(0, .75, -.005, .127, cap, 0, { ...o(5), seg: 12, s: [1, .82, 1.02] }); b.box(0, .755, .13, .17, .02, .14, cap, 0, o(5)); }
  const arm = (q, e, h) => { b.tube([q * .205, .45, 0], e, .058, top, 0, { ...o(6), r1: .05 }); b.tube(e, h, .05, top, 0, { ...o(6), r1: .038 }); b.sphere(h[0], h[1], h[2], .045, skin, 0, { ...o(3), seg: 8 }); };
  if (pose === 'phone') { arm(1, [.25, .22, .10], [.09, .37, .32]); arm(-1, [-.25, .22, .10], [-.06, .36, .32]); b.box(.015, .36, .36, .15, .085, .014, 0x18181d, 0, o(7)); }
  else if (pose === 'cheer') { arm(1, [.33, .62, .03], [.27, .92, .05]); arm(-1, [-.33, .62, .03], [-.25, .94, .05]); }
  else if (pose === 'call') { arm(1, [.33, .30, .08], [.14, .66, .06]); arm(-1, [-.27, .18, -.02], [-.22, -.04, .06]); }
  else if (pose === 'drive') { arm(1, [.24, .20, .14], [.14, .30, .40]); arm(-1, [-.24, .20, .14], [-.14, .30, .40]); }
  else { arm(1, [.27, .18, .0], [.24, -.06, .06]); arm(-1, [-.27, .18, .0], [-.24, -.06, .06]); }
  b.pop(); b.pop();
}
