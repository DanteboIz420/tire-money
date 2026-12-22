import { clamp, lerp, smooth, wrapPi } from '../util.js';

// Two-axle car with real slip-angle tyres. The front wheels are steered toward the direction of travel by default
// (what a loose steering wheel does in a slide), and the player's input is added on top. That one rule is what makes
// holding a drift feel natural: steer in for more angle, steer out for less.
export const TUNES = [
  { name: 'BOXER', m: 1120, I: 1500, a: 1.26, b: 1.02, mu: 1.13, muR: 1.12, power: 330e3, grip: .155, peakR: .20, carve: 1.28, steer: .66, top: 58, drag: .52, brake: 13500 },
  { name: 'KITE GT', m: 1320, I: 2050, a: 1.30, b: 1.35, mu: 1.17, muR: 1.14, power: 410e3, grip: .150, peakR: .20, carve: 1, steer: .68, top: 64, drag: .55, brake: 15500 },
  // heavier and longer than the coupes: slower to swing, very hard to unsettle, big shove out of a corner
  { name: 'BARON', m: 1480, I: 2420, a: 1.38, b: 1.42, mu: 1.18, muR: 1.13, power: 470e3, grip: .150, peakR: .205, carve: 1.06, steer: .69, top: 66, drag: .56, brake: 17500 },
];
const G = 9.81, R = .335;
const tyre = s => s < 1 ? s * (1.5 - .5 * s * s) : lerp(1, .84, smooth(1, 4.5, s)); // rises to 1 at the slip peak, then lets go gently

export class CarPhysics {
  constructor(k = 0) { this.setTune(k); this.reset(0, 0, 0); }
  setTune(k) { this.t = TUNES[k]; }
  reset(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw; this.vx = 0; this.vz = 0; this.r = 0; this.wr = 0; this.steer = 0; this.beta = 0; this.speed = 0; this.slipR = 0; this.slipF = 0; this.ax = 0; this.ay = 0;
    this.throttle = 0; this.brake = 0; this.hand = 0; this.fwd = 0; this.lat = 0; this.gear = 1; this.rpm = 900; this.shift = 0; this.surface = 1; this.hbHeat = 0; this.reversing = false;
  }
  // input: { steer -1..1 (+ = left), gas 0..1, brake 0..1, hand 0..1 }
  step(dt, inp) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n; for (let i = 0; i < n; i++) this.sub(h, inp);
    this.gearbox(dt, inp);
  }
  sub(h, inp) {
    const t = this.t, s = Math.sin(this.yaw), c = Math.cos(this.yaw), L = t.a + t.b;
    // forward = (sin yaw, cos yaw); left = (cos yaw, -sin yaw)
    let vf = this.vx * s + this.vz * c, vl = this.vx * c - this.vz * s; const sp = Math.hypot(vf, vl);
    const beta = sp > .8 ? Math.atan2(vl, Math.max(Math.abs(vf), .001)) : 0; this.beta = sp > .8 ? Math.atan2(vl, vf) : 0;
    this.throttle += (inp.gas - this.throttle) * (1 - Math.exp(-h * 14)); this.brake += (inp.brake - this.brake) * (1 - Math.exp(-h * 18)); this.hand += (inp.hand - this.hand) * (1 - Math.exp(-h * 26));

    // ---- steering: self-aligning base + player ----
    const vfl = vl + t.a * this.r, travel = vf > 1 ? Math.atan2(vfl, vf) : 0, drift = smooth(.10, .30, Math.abs(beta)) * smooth(3, 7, vf);
    const grab = Math.atan(L * t.mu * G * 1.15 / Math.max(sp * sp, 4)) + t.grip * 1.25; const reach = lerp(Math.min(t.steer, grab), t.steer * lerp(.92, .55, smooth(14, 32, sp)), drift);
    const target = clamp(travel * lerp(.25, .92, drift) * smooth(2, 6, vf) + inp.steer * reach, -.80, .80);
    this.steer += (target - this.steer) * (1 - Math.exp(-h * lerp(11, 17, drift)));

    // ---- loads ----
    const W = t.m * G, tr = clamp(this.ax * .055, -.17, .17); const Fzf = W * (t.b / L - tr) * 1, Fzr = W * (t.a / L + tr);
    const surf = this.surface;

    // ---- front tyres ----
    const af = Math.atan2(vfl, Math.abs(vf) + .6) - this.steer * (vf < -.5 ? -1 : 1), sf = Math.abs(Math.tan(clamp(af, -1.4, 1.4))) / t.grip; this.slipF = sf;
    const Ff = -Math.sign(af) * tyre(sf) * t.mu * Fzf * surf; const bf = -Math.sign(vf) * this.brake * t.brake * .58 * smooth(0, 1.5, Math.abs(vf));

    // ---- rear axle: wheel spin is its own state, so throttle and handbrake break traction by themselves ----
    const wantRev = inp.brake > .1 && inp.gas < .1 && vf < 1.2; this.reversing = wantRev;
    const wv = this.wr * R; let force = Math.min(t.power * this.throttle / Math.max(Math.abs(wv), 7.5), 15500 * this.throttle) * smooth(t.top * 1.25, t.top * .9, wv);
    if (wantRev) force = -6500 * this.brake * smooth(-13, -8, vf);
    const kap = (wv - vf) / Math.max(Math.abs(vf), Math.abs(wv) * .35, 2.4), vrl = vl - t.b * this.r, ar = vrl / (Math.abs(vf) + 1.0);
    const sx = kap / .13, sy = ar / t.peakR, sr = Math.hypot(sx, sy) || 1e-6; this.slipR = sr;
    const F = tyre(sr) * t.muR * Fzr * surf; let Fx = F * sx / sr, Fy = -F * sy / sr;
    Fy *= 1 - .42 * this.hand;
    let brk = (wantRev ? 0 : this.brake * t.brake * .30) + this.hand * 16000; const Iw = 62; // effective driveline inertia, in kg at the contact patch
    let wn = this.wr + (force - Fx) / (Iw * R) * h * 1; const bd = brk / (Iw * R) * h; wn = Math.abs(wn) < bd ? 0 : wn - Math.sign(wn) * bd;
    wn -= wn * .25 * h; this.wr = clamp(wn, -45, 235);

    // ---- body ----
    const cs = Math.cos(this.steer), ss = Math.sin(this.steer);
    let fx = Fx + bf * cs - Ff * ss - vf * Math.abs(vf) * t.drag - vf * 14, fy = Fy + Ff * cs + bf * ss;
    let mz = (Ff * cs + bf * ss) * t.a - Fy * t.b;
    // drift helper: keeps speed alive in a powered slide, damps wild rotation, and leans against a full spin
    const sl = smooth(.16, .50, Math.abs(beta)) * smooth(3, 8, sp) * (vf > 0 ? 1 : 0), cruise = 11.2 + 4.4 * this.throttle;
    if (sl > 0) { const push = clamp((cruise - sp) * .9, -4.2, 2.6) * sl * (sp > cruise ? 1 : this.throttle) * (1 - this.hand); fx += push * t.m * vf / sp; fy += push * t.m * vl / sp; }
    const over = Math.max(0, Math.abs(beta) - .80); if (sp > 6 && vf > -2) mz += Math.sign(beta) * over * over * t.I * 26 * (1 - .5 * this.hand) + Math.sign(beta) * over * t.I * 3.2;
    mz -= this.r * t.I * lerp(.7, 1.55, drift) * smooth(1, 6, sp); 
    if (sp < 5 && this.throttle < .2 && this.brake < .1) { const k = (1 - sp / 5) * 1.6; fx -= vf * t.m * k; fy -= vl * t.m * k * 2; mz -= this.r * t.I * 4 * k; }
    this.ax += (fx / t.m - this.ax) * (1 - Math.exp(-h * 9)); this.ay += (fy / t.m - this.ay) * (1 - Math.exp(-h * 9));
    vf += (fx / t.m) * h; vl += (fy / t.m) * h; this.r = clamp(this.r + mz / t.I * h, -4.6, 4.6);
    if (sl > 0) { // carve: bends the path toward the nose, so a slide wraps around a roundabout instead of washing wide
      const th = Math.sign(beta) * (3.4 + 3.0 * this.throttle) * t.carve * sl * (1 - .75 * this.hand) / Math.max(sp, 6) * h, a = Math.cos(th), b = Math.sin(th), q = vf * a + vl * b; vl = vl * a - vf * b; vf = q; }
    this.vx = vf * s + vl * c; this.vz = vf * c - vl * s; // rotate back with the old heading, then turn the body
    this.x += this.vx * h; this.z += this.vz * h; this.yaw = wrapPi(this.yaw + this.r * h); this.speed = Math.hypot(vf, vl); this.fwd = vf; this.lat = vl;
  }
  // Roundabout assist: only while already sliding around a ring the right way, lean the path back toward the lane.
  // It never steers the car and lets go when the player turns away, so leaving through any exit still works.
  guide(dt, rings, inp) {
    if (this.speed < 6 || this.fwd < 1) return; const sl = smooth(.17, .42, Math.abs(this.beta)); if (sl <= 0) return;
    for (const c of rings) {
      const dx = this.x - c.x, dz = this.z - c.z, d = Math.hypot(dx, dz); if (d > c.ro + 9 || d < c.ri - 1) continue; const ux = dx / d, uz = dz / d, vt = (this.vx * uz - this.vz * ux) / this.speed, dir = Math.sign(vt); // dir 1 = turning left
      if (Math.abs(vt) < .45 || Math.sign(-this.beta) !== dir) continue; const vr = this.vx * ux + this.vz * uz, mid = lerp(c.ri, c.ro, .5), w = sl * smooth(.45, .8, Math.abs(vt)) * smooth(c.ro + 9, c.ro + 1, d) * smooth(-.75, -.15, inp.steer * dir) * inp.gas;
      const k = clamp(((d - mid) * .085 + vr * .10), -.42, .95) * w * dt * dir, cs = Math.cos(k), sn = Math.sin(k), vx = this.vx, vz = this.vz; this.vx = vx * cs + vz * sn; this.vz = vz * cs - vx * sn; this.r += k * .55; const over = this.speed - 15.5 - (c.ro - 26) * .15; if (over > 0) { const q = 1 - Math.min(over * .5, 2.6) * w * dt / this.speed; this.vx *= q; this.vz *= q; }
    }
  }
  gearbox(dt, inp) {
    const v = Math.abs(this.wr * R), top = [0, 12, 21, 31, 42, 54, 72]; this.shift = Math.max(0, this.shift - dt);
    const slide = Math.abs(this.beta) > .3; const lo = top[this.gear - 1] * (slide ? .55 : .74);
    if (v > top[this.gear] * .97 && this.gear < 6 && this.shift <= 0) { this.gear++; this.shift = .22; this.shifted = 1; } else if (this.gear > 1 && v < lo && this.shift <= 0) { this.gear--; this.shift = .12; this.shifted = -1; }
    const t = 950 + 7100 * clamp(v / top[this.gear], 0, 1.04) * (this.shift > 0 && this.shifted > 0 ? .8 : 1) + inp.gas * 350; this.rpm += (t - this.rpm) * (1 - Math.exp(-dt * 16));
  }
  impulse(nx, nz, depth, px, pz, bounce = .35) { // push out of a wall and kick the body
    this.x += nx * depth; this.z += nz * depth; const rx = px - this.x, rz = pz - this.z, t = this.t;
    const vx = this.vx + this.r * rz, vz = this.vz - this.r * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const cr = rz * nx - rx * nz, k = 1 / t.m + cr * cr / t.I, j = -(1 + bounce) * vn / k; this.vx += nx * j / t.m; this.vz += nz * j / t.m; this.r += cr * j / t.I * .6;
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * t.m * .12, -j * .25, j * .25); this.vx += tx * jt / t.m; this.vz += tz * jt / t.m; return -vn;
  }
}

// Drives itself around a circle, sideways. Used for the title screen and for testing that the car can hold a drift.
export function driftBot(p, cx, cz, rad, dir = 1) {
  const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const tx = uz * dir, tz = -ux * dir; // travel direction; dir=1 turns left
  const vt = p.vx * tx + p.vz * tz, vr = p.vx * ux + p.vz * uz, err = d - rad, ang = -p.beta * dir;
  const goal = clamp(.796 + err * .04 + vr * .195, .25, .95);
  const st = clamp((goal - ang) * 1.138 - (p.r * dir - Math.max(vt, 5) / rad) * 1.621, -1, 1);
  return { steer: st * dir, gas: 1, brake: 0, hand: ang < .20 && p.speed > 8 ? 1 : 0 };
}
