import * as THREE from 'three';
import { Pipeline } from '../gfx/pipeline.js';
import { U, initNoise, applyMood, MOODS, look } from '../gfx/globals.js';
import { World } from '../world/world.js';
import { RB } from '../world/layout.js';
import { Skids } from '../gfx/skids.js';
import { Smoke } from '../gfx/smoke.js';
import { flame, Flecks, Cones, Gulls } from '../gfx/fx.js';
import { Car, SPECS } from '../car/cars.js';
import { CarPhysics, driftBot } from './physics.js';
import { Input } from './input.js';
import { Score } from './score.js';
import { Hud } from '../ui/hud.js';
import { Sound } from '../audio.js';
import { Q, LEVEL, TOUCH, booted, lost } from '../gfx/quality.js';
import { clamp, damp, lerp, smooth, wrapPi, TAU } from '../util.js';

const ACC = [ // smoke tints earned by long combos, darkest to brightest
  [0x5a4a9c, 0x8d6fc4, 0xd795d2, 0xffc0c9, 0xfff0e2], [0x7a2f6e, 0xc24a86, 0xf27a8a, 0xffb48f, 0xfff0cf], [0x2a62b0, 0x3aa6cf, 0x86e2dc, 0xcdf8e4, 0xfdfff2],
];
const rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

export function boot(q) {
  THREE.ColorManagement.enabled = false; const canvas = document.getElementById('gl'); canvas.tabIndex = -1;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(1); r.getContext().getExtension('EXT_float_blend');
  initNoise(); const moods = Object.keys(MOODS); let mood = q.get('mood') || 'golden'; applyMood(mood);
  const pipe = new Pipeline(r), skids = new Skids(r), world = new World(pipe), smoke = new Smoke(pipe), flecks = new Flecks(pipe), cones = new Cones(pipe, world), gulls = new Gulls(pipe);
  world.flames.forEach(f => pipe.glass.add(flame(f)));
  // computers build all the cars up front; phones build the others when they are picked
  const cars = [], garage = k => cars[k] || (cars[k] = new Car(k, 0, {})); if (!LEVEL) SPECS.forEach((_, k) => garage(k)); let kind = 2, car = garage(kind); car.addTo(pipe); const phys = new CarPhysics(kind), hud = new Hud(document.getElementById('ui')), snd = new Sound(), input = new Input(canvas), score = new Score((w, t) => hud.say(w, t)); hud.onSay = w => { if (state === 'play') snd.pop(w === 'me'); };
  const cam = new THREE.PerspectiveCamera(25, 1, 6, 900); let state = 'title', time = 0, scale = 1, yaw = .62, pitch = .80, dist = 34, shake = 0, roll = 0, bot = { c: RB[0], r: 21.5, d: 1 }; const focus = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3(); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vis = { roll: 0, vr: 0, pitch: 0, vp: 0, y: 0, vy: 0, brake: 0 }; let rum = 0, stuck = 0, slip = 0, tint = 0, acc = 0, emitR = [0, 0, 0, 0], moodT = 1, petal = 0;

  function size() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), px = w * h * dpr * dpr, k = Math.min(1, Math.sqrt(Q.px / px)) * scale, W = Math.max(2, Math.round(w * dpr * k)), H = Math.max(2, Math.round(h * dpr * k)); r.setSize(W, H, false); pipe.setSize(W, H); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const framing = () => { input.zoom = input.kind !== 'touch' ? 1 : innerHeight < 520 ? .74 : .86; }; // small screens sit closer to the car
  addEventListener('resize', () => { size(); if (input.kind === 'touch') framing(); }); size();
  function info() { hud.carInfo(SPECS[kind], SPECS[kind].paints[car.paint].n, MOODS[mood].label); }
  function swap(d = 1) { car.removeFrom(pipe); kind = (kind + d + SPECS.length) % SPECS.length; car = garage(kind); car.addTo(pipe); phys.setTune(kind); snd.setCar(kind); info(); if (state === 'play') { hud.toast(SPECS[kind].name); puff(14); } }
  function paint() { const n = car.setPaint((car.paint + 1) % SPECS[kind].paints.length); info(); if (state === 'play') hud.toast(n); }
  function sky() { mood = moods[(moods.indexOf(mood) + 1) % moods.length]; moodT = 0; info(); if (state === 'play') hud.toast(MOODS[mood].label); }
  function puff(n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU; smoke.emit(phys.x + Math.cos(a) * 1.4, .4, phys.z + Math.sin(a) * 1.4, Math.cos(a) * 4, 1, Math.sin(a) * 4, .5, 1.8, 1.4 + Math.random(), .8, 0); } }
  // Start on the ring, facing up the screen: left is left, and a beginner who just holds left links laps straight away.
  function spawn() { phys.reset(17, -12.2, -2.40); score.reset(); skids.last = []; vis.y = 0; }
  function play() { snd.start(); if (state === 'title') { spawn(); setTimeout(() => state === 'play' && hud.say('me', 'here'), 700); } state = 'play'; hud.show(false); canvas.focus({ preventScroll: true }); framing(); }
  function pause() { if (state === 'play') { state = 'pause'; hud.show(true, true); hud.keys(input.kind); } else if (state === 'pause') play(); }
  input.bind(['Enter', 'NumpadEnter'], () => { if (state !== 'play' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) play(); }); input.bind('PadA', () => state !== 'play' && play()); input.bind(['Escape', 'KeyP', 'PadStart'], pause);
  input.bind(['KeyV', 'PadY'], () => swap()); input.bind(['KeyC', 'PadX'], paint); input.bind(['KeyT', 'PadLB'], sky); const music = () => { const on = snd.toggle(); hud.q('mu').textContent = on ? 'Music on' : 'Music off'; if (state === 'play') hud.toast(on ? 'Music on' : 'Music off'); }; input.bind('KeyM', music); input.bind(['KeyR', 'PadBack'], () => { if (state === 'play') { spawn(); cones.reset(); } }); input.bind('KeyH', () => document.body.classList.toggle('clean'));
  input.bind(['PadLeft'], () => state !== 'play' && swap(-1)); input.bind(['PadRight'], () => state !== 'play' && swap(1)); input.bind('kind', k => hud.keys(k)); input.bind('pause', pause); input.bind('pad', () => hud.toast('Controller connected'));
  hud.q('go').onclick = play; hud.q('nc').onclick = () => swap(1); hud.q('pc').onclick = () => swap(-1); hud.q('pt').onclick = paint; hud.q('td').onclick = sky; hud.q('mu').onclick = music; hud.q('rs').onclick = () => { play(); spawn(); cones.reset(); }; document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); if (snd.ok) document.hidden ? snd.c.suspend() : snd.c.resume(); });
  canvas.addEventListener('click', () => { if (state !== 'play') play(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost(); hud.gone(); });
  input.touch(hud.touch); snd.setCar(kind); if (TOUCH) input.set('touch'); hud.keys(input.kind); hud.show(true, false); info(); hud.toastEl.textContent = '';
  phys.reset(bot.r, 0, Math.PI); phys.vz = -13; phys.wr = 40;

  function wheels(dt) { // smoke, tyre marks and crumbs, wheel by wheel
    const s = Math.sin(phys.yaw), c = Math.cos(phys.yaw), S = SPECS[kind], wv = phys.wr * .335, road = world.F.r(phys.x, phys.z); let total = 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, q = i % 2 ? 1 : -1, lz = front ? S.axF : S.axR, lx = q * (front ? S.trF : S.trR), x = phys.x + s * lz + c * lx, z = phys.z + c * lz - s * lx; const vf = phys.fwd - phys.r * lx, vl = phys.lat + phys.r * lz; let sl, dx = s, dz = c;
      if (front) { const st = phys.steer, a = Math.atan2(vl, Math.abs(vf) + .5) - st; sl = Math.max(0, Math.abs(a) - .16) * Math.min(phys.speed, 20) * 1.1; dx = Math.sin(phys.yaw + st); dz = Math.cos(phys.yaw + st); } else sl = Math.hypot(wv - vf, vl) * (phys.slipR > 1 ? 1 : .25);
      const mv = Math.hypot(phys.vx, phys.vz), ux = mv > 1 ? phys.vx / mv : dx, uz = mv > 1 ? phys.vz / mv : dz, wd = S[front ? 'wF' : 'wR'] * .5, off = world.F.r(x, z) > 0; const across = Math.abs(ux * dz - uz * dx); // a sideways tyre leaves a wider mark
      const k = off ? smooth(.5, 5, phys.speed) * .5 : smooth(1.4, front ? 6 : 8, sl) * (front ? .50 : .95); skids.add(i, x, z, ux, uz, lerp(wd, wd * 1.55, across), k * (.86 + Math.random() * .14));
      const it = smooth(front ? 5 : 2.6, front ? 12 : 11, sl) * (off ? .25 : 1) * (front ? .35 : 1); if (!front) total += it * .5; emitR[i] += it * dt * (front ? 130 : 62) * Q.puffs; while (emitR[i] > 1) { emitR[i]--; const j = Math.random, back = clamp((wv - vf) * .20, -2, 6), g = 1 - it * .15;
        smoke.emit(x + (j() - .5) * .3 - s * .15, .16 + j() * .2, z + (j() - .5) * .3 - c * .15, phys.vx * .26 * g - s * back + (j() - .5) * 2.2, .5 + j() * 1.7, phys.vz * .26 * g - c * back + (j() - .5) * 2.2, .26 + j() * .16, (front ? .72 : 1.35) + (!front && j() < .16 ? 1.5 + j() * 1.1 : j() * 1.15) * it + it * .35, 2.3 + j() * 2.7 + it * .7, off ? .55 : .62 + it * .38, clamp(tint + (j() - .5) * .3 * tint)); }
      if (!front && it > .5 && Math.random() < dt * 24) flecks.add(x, .12, z, -s * 5 + (Math.random() - .5) * 4 + phys.vx * .3, 2 + Math.random() * 2.5, -c * 5 + (Math.random() - .5) * 4 + phys.vz * .3, .045 + Math.random() * .04, .7, 0x1c1b22, 2);
    } skids.flush(); return total;
  }
  const pops = () => { const s = Math.sin(phys.yaw), c = Math.cos(phys.yaw), [px, pz] = SPECS[kind].pipes, z = pz; for (const q of [-px, px]) for (let i = 0; i < 4; i++) flecks.add(phys.x + s * z + c * q, .26, phys.z + c * z - s * q, phys.vx * .85 - s * (4 + i * 2.6), .3, phys.vz * .85 - c * (4 + i * 2.6), .24 - i * .035, .09 + Math.random() * .05, i < 2 ? 0xfff0c0 : 0xff8a30, 0); };

  // Sharpness follows speed: drop a step when frames run late, climb back when there is room. Two traps: a step that keeps failing
  // waits longer each time, and a phone in battery saver is held at 30 fps, where dropping does nothing, so undo it and stay sharp.
  let good = 0, wait = 5, justRaised = false, last = performance.now(), slow = 0, nf = 0, tf = 0, secs = 0, from = 0, was = 0, hold = 0; const stats = window.STATS = { ms: 0, fps: 0 };
  function judge() {
    secs++; if (secs === 3) booted(); if (hold > 0) { hold--; slow = 0; return; } if (document.visibilityState !== 'visible') return;
    if (stats.fps < 48) { good = 0; if (++slow < 2) return; slow = 0; if (from && was && stats.fps < was * 1.07 && scale < .8) { scale = from; from = 0; hold = 45; size(); return; } if (scale > .5) { if (!from) { from = scale; was = stats.fps; } if (justRaised) wait = Math.min(120, wait * 2); justRaised = false; scale *= .86; size(); } }
    else { slow = 0; from = 0; if (stats.fps > 56 && scale < 1 && ++good >= wait) { scale = Math.min(1, scale / .86); size(); good = 0; justRaised = true; } }
  }
  let drawn = 0; const ready = () => { const l = document.querySelector('.load'); if (l) l.remove(); };
  function frame(now) { if (++drawn === 3) ready(); const raw = (now - last) / 1000; last = now; tick(clamp(raw, 0, .05)); nf++; tf += raw; if (tf > 1) { stats.fps = nf / tf; stats.scale = scale; judge(); nf = tf = 0; } requestAnimationFrame(frame); }
  function tick(dt) {
    const live = state === 'play'; if (state === 'pause') { snd.update(dt, phys, input.out, 0, 0); input.update(dt, phys, null); pipe.render(cam, focus); return; }
    time += dt; U.uTime.value = time; if (moodT < 1) { moodT = Math.min(1, moodT + dt * .8); applyMood(mood, 1 - Math.exp(-dt * 5)); if (moodT >= 1) applyMood(mood); }
    const user = input.update(dt, phys, aim); let inp = user; if (!live) inp = driftBot(phys, bot.c.x, bot.c.z, bot.r, bot.d); if (window.BOT) inp = window.BOT(phys, world) || inp;
    const g0 = phys.gear, th0 = phys.throttle, off = world.F.r(phys.x, phys.z); phys.surface = off > 5.2 ? .72 : off > 0 ? .92 : 1; phys.step(dt, inp); if (live && !window.BOT) phys.guide(dt, RB, inp);
    const hit = world.collide(phys); if (hit > 1.2) { shake = Math.max(shake, clamp(hit / 14)); if (live) { snd.thud(hit); input.rumble(hit / 12, .5, 160); score.crash(hit); } const n = Math.min(26, hit * 2.4); for (let i = 0; i < n; i++) flecks.add(phys.x + (Math.random() - .5) * 2, .5, phys.z + (Math.random() - .5) * 2, phys.vx * .4 + (Math.random() - .5) * 13, 2 + Math.random() * 5, phys.vz * .4 + (Math.random() - .5) * 13, .06, .35 + Math.random() * .4, Math.random() < .5 ? 0xffe09a : 0xff9a3c, 0); if (hit > 4) puff(5); }
    const cn = cones.update(dt, phys); if (cn && live) { snd.cone(); score.pend += 0; score.total += cn * 25; if (Math.random() < .35) score.line('cone'); input.rumble(.2, .3, 60); } if (phys.gear > g0 && phys.rpm > 5200 || (th0 > .75 && inp.gas < .1 && phys.rpm > 5600 && Math.random() < .3)) pops();
    const want = live && score.mult >= 4 ? 1 : 0; tint = damp(tint, want * (score.mult >= 8 ? 1 : .85), 1.6, dt); const ai = score.mult >= 8 ? 1 : score.mult >= 6 ? 2 : 0; if (want && ai !== acc) acc = ai; ACC[acc].forEach((h, i) => { const e = rgb(h), v = look.accent[i], k = 1 - Math.exp(-dt * 2.5), n = 1 - U.uNight.value * .35; v.x += (e[0] * n - v.x) * k; v.y += (e[1] * n - v.y) * k; v.z += (e[2] * n - v.z) * k; });
    if (live && inp.gas > .5 && inp.brake < .1 && inp.hand < .1 && phys.speed < .5) { stuck += dt; if (stuck > 1.6) { stuck = -4; hud.toast(input.kind === 'pad' ? 'Stuck? Hold LT, or press View' : input.kind === 'touch' ? 'Stuck? Hold brake to back up' : input.kind === 'mouse' ? 'Stuck? Press R' : 'Stuck? Hold S, or press R'); } } else stuck = Math.min(stuck, 0) + (stuck < 0 ? dt : 0);
    slip = wheels(dt); smoke.update(dt, phys, time); gulls.update(dt, time);
    if (live) { const ev = score.update(dt, phys, slip); if (ev === 'mult') { hud.mult(score.mult); snd.mult(score.mult); } if (ev === 'bank') snd.bank(); if (ev === 'lap') { snd.bank(); hud.toast('Full lap'); } if (ev === 'tires') { hud.red('New tires'); snd.pop(true); setTimeout(() => score.line('tires', 'them', true), 900); puff(8); } if (slip > .3 && input.kind === 'pad') { rum -= dt; if (rum <= 0) { rum = .1; input.rumble(slip * .22, slip * .5, 130); } } }
    // petals near the cherry trees
    petal -= dt; if (petal <= 0) { petal = .035; const b = world.blossom, d = Math.hypot(phys.x - b.x, phys.z - b.z); if (d < 75) { const a = Math.random() * TAU, R = Math.sqrt(Math.random()) * 40; flecks.add(b.x + Math.cos(a) * R, 3 + Math.random() * 7, b.z + Math.sin(a) * R, 0, 0, 0, .10 + Math.random() * .05, 6, Math.random() < .5 ? 0xf7b2c8 : 0xfbd3de, 1); if (d < 42 && phys.speed > 6) for (let i = 0; i < 2; i++) flecks.add(phys.x + (Math.random() - .5) * 3, .1, phys.z + (Math.random() - .5) * 3, phys.vx * .4 + (Math.random() - .5) * 4, 2 + Math.random() * 3, phys.vz * .4 + (Math.random() - .5) * 4, .11, 3.5, 0xf7b2c8, 1); } } flecks.update(dt, time, phys);

    // ---- car body on its springs ----
    const gy = world.height(phys.x, phys.z); vis.vy += ((gy - vis.y) * 260 - vis.vy * 20) * dt; vis.y += vis.vy * dt; const sp = (a, v, t, k, d) => { vis[v] += ((t - vis[a]) * k - vis[v] * d) * dt; vis[a] += vis[v] * dt; }; sp('roll', 'vr', clamp(-phys.ay * .0072, -.085, .085), 170, 15); sp('pitch', 'vp', clamp(-phys.ax * .0050, -.05, .05), 150, 14); const hum = Math.sin(time * 71) * .0016 * (1 + phys.throttle * 2);
    car.root.position.set(phys.x, vis.y, phys.z); car.root.rotation.y = phys.yaw; car.body.rotation.set(vis.pitch, 0, -vis.roll); car.body.position.y = hum - Math.abs(vis.roll) * .1;
    car.wheels.forEach(w => { const om = w.front ? phys.fwd / .33 : phys.wr; w.spin.rotation.y = (w.spin.rotation.y + clamp(om, -34, 34) * dt * w.q) % TAU; const bl = Math.abs(om) > 26; w.blur.visible = bl; w.spokes.visible = !bl; w.tilt.rotation.z = (w.q > 0 ? -1 : 1) * (Math.PI / 2 - (w.front ? .085 : .06)); if (w.front) w.piv.rotation.y = phys.steer; }); car.sync();
    vis.brake = damp(vis.brake, inp.brake > .1 || inp.hand > .1 ? 1 : 0, 18, dt); U.uBrake.value = vis.brake; car.u.uBrake.value = vis.brake; car.u.uHead.value = smooth(.2, .6, U.uNight.value); U.uCar.value.set(phys.x, vis.y, phys.z); U.uCarF.value.set(Math.sin(phys.yaw), Math.cos(phys.yaw));

    // ---- camera ----
    const lead = live ? .42 * clamp(dist / 50, .4, 1) : .1; tmp.set(phys.x + phys.vx * lead, .4, phys.z + phys.vz * lead); if (!live) { const s = hud.root.clientWidth > 820 ? 1 : 0; tmp.x += (-Math.cos(yaw) * 4.2 + Math.sin(yaw) * .5) * s; tmp.z += (Math.sin(yaw) * 4.2 + Math.cos(yaw) * .5) * s; } if (!live && cam.aspect < 1) { tmp.x += Math.sin(yaw) * 4.6; tmp.z += Math.cos(yaw) * 4.6; } const fk = focus.lengthSq() === 0 ? 1e3 : live ? 5.5 : 8; focus.x = damp(focus.x, tmp.x, fk, dt); focus.z = damp(focus.z, tmp.z, fk, dt); focus.y = .4;
    const base = live ? 43 + clamp(phys.speed, 0, 34) * .46 : 29; dist = damp(dist, base * (live ? input.zoom : 1), live ? 1.8 : 1.4, dt); yaw = damp(yaw, live ? .62 + input.orbit : .62 + Math.sin(time * .11) * .30, 4, dt); pitch = damp(pitch, live ? .86 : .70, 1.6, dt); shake = Math.max(0, shake - dt * 2.4); roll = damp(roll, calm ? 0 : clamp(-phys.beta * .035, -.03, .03) * smooth(4, 12, phys.speed), 3, dt); const sk = calm ? 0 : shake * shake * 1.0;
    const fov = 25; if (cam.aspect < 1) cam.fov = fov * 1.5; else cam.fov = fov; cam.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist + Math.sin(time * 61) * sk * .6, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist + Math.cos(time * 53) * sk * .6); cam.up.set(0, 1, 0); cam.lookAt(focus.x, focus.y, focus.z); cam.rotateZ(roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uRef.value = dist; U.uCut.value = 4.5;
    // pointer on the ground, for mouse steering
    tmp.set(input.m.x / innerWidth * 2 - 1, 1 - input.m.y / innerHeight * 2, .5).unproject(cam).sub(cam.position); const k = -cam.position.y / Math.min(tmp.y, -.001); aim.set(cam.position.x + tmp.x * k, 0, cam.position.z + tmp.z * k);
    pipe.render(cam, focus); tmp.set(phys.x, 1.6, phys.z).project(cam); hud.update(dt, score, phys, (tmp.x * .5 + .5) * innerWidth, (-tmp.y * .5 + .5) * innerHeight); snd.update(dt, phys, inp, slip, live ? 1 : 0);
  }
  window.GAME = { Q, LEVEL, driftBot, RB, phys, score, smoke, world, pipe, cam, input, tick, play, spawn, swap, paint, sky, snd, skids, hud, setMood: m => { mood = m; applyMood(m); info(); }, get car() { return car; }, get state() { return state; }, set scale(v) { scale = v; size(); }, set dist(v) { dist = v; } };
  if (q.has('step')) { for (let i = 0; i < +q.get('step'); i++) tick(1 / 60); ready(); } else requestAnimationFrame(t => { last = t; frame(t); });
}
