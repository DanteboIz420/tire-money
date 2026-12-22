import { clamp, wrapPi, smooth } from '../util.js';

// Keyboard, mouse and Xbox pad all feed one { steer, gas, brake, hand } state. Whatever was touched last is "active".
export class Input {
  constructor(el) {
    this.k = new Set(); this.on = {}; this.kind = 'keys'; this.m = { x: 0, y: 0, l: false, r: false, mid: false }; this.orbit = 0; this.zoom = 1; this.st = 0; this.pads = []; this.look = 0; this.out = { steer: 0, gas: 0, brake: 0, hand: 0 };
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault(); if (e.repeat) return; this.k.add(c); if (/^(Key[WASD]|Arrow|Space)/.test(c)) this.set('keys'); this.fire('any'); this.fire(c); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.m.l = this.m.r = this.m.mid = false; });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.set('touch'); }, true); this.t = { on: false, x0: 0, x: 0, hand: false, brake: false }; this.ts = 0;
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return this.fire('any'); if (e.button === 0) this.m.l = true; if (e.button === 2) this.m.r = true; if (e.button === 1) { this.m.mid = true; e.preventDefault(); } this.m.x = e.clientX; this.m.y = e.clientY; if (e.button !== 1) this.set('mouse'); try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } this.fire('any'); });
    addEventListener('pointerup', e => { if (e.button === 0) this.m.l = false; if (e.button === 2) this.m.r = false; if (e.button === 1) this.m.mid = false; });
    addEventListener('pointermove', e => { if (this.m.mid) this.orbit -= e.movementX * .006; this.m.x = e.clientX; this.m.y = e.clientY; }); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * .0011), .5, 1.9); }, { passive: false });
    addEventListener('gamepadconnected', e => { this.set('pad'); this.fire('pad', e.gamepad.id); });
  }
  // Thumbs: slide anywhere on the left to steer (touching it is also the gas), two buttons on the right.
  touch(root) {
    const t = this.t, zone = root.querySelector('.steer'), track = root.querySelector('.track'), knob = track.firstElementChild, R = 58; let id = null;
    const draw = () => { knob.style.transform = `translateX(${clamp(t.x - t.x0, -R, R).toFixed(1)}px)`; }, home = () => { t.on = false; id = null; t.x = t.x0 = 0; track.classList.remove('on'); track.style.left = track.style.top = ''; draw(); };
    zone.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { zone.setPointerCapture(id); } catch { /* finger already up */ } t.on = true; t.x0 = t.x = e.clientX; const b = zone.getBoundingClientRect(); track.classList.add('on', 'used'); track.style.left = clamp(e.clientX - b.left, 84, b.width) + 'px'; track.style.top = clamp(e.clientY - b.top, 30, b.height - 34) + 'px'; draw(); });
    zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; t.x = e.clientX; const o = t.x - t.x0; if (Math.abs(o) > R + 10) t.x0 = t.x - Math.sign(o) * (R + 10); draw(); }); // the centre follows a long slide, so turning back is instant
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, e => { if (e.pointerId === id) home(); });
    for (const [c, k] of [['.hb', 'hand'], ['.br', 'brake']]) { const b = root.querySelector(c), off = () => { t[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch { /* finger already up */ } t[k] = true; b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off); this.bind('release', off); }
    root.querySelector('.pz').addEventListener('pointerdown', () => { home(); this.fire('release'); this.fire('pause'); }); addEventListener('blur', () => { home(); this.fire('release'); });
    root.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault()); // no zooming or text magnifier mid-drift
  }
  set(k) { if (this.kind !== k) { this.kind = k; this.fire('kind', k); } }
  fire(n, d) { (this.on[n] || []).forEach(f => f(d)); }
  bind(n, f) { for (const k of [].concat(n)) (this.on[k] = this.on[k] || []).push(f); }
  rumble(a, b, ms = 90) { if (this.kind === 'touch') { if (a > .3 && navigator.vibrate) navigator.vibrate(Math.min(60, ms * a)); return; } const v = this.pad && this.pad.vibrationActuator; if (v && this.kind === 'pad' && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(a), weakMagnitude: clamp(b) }).catch(() => { }); }
  update(dt, car, aim) {
    const k = this.k, o = this.out, dn = (...c) => c.some(x => k.has(x)); let steer = 0, gas = 0, brake = 0, hand = 0;
    const kx = (dn('KeyA', 'ArrowLeft') ? 1 : 0) - (dn('KeyD', 'ArrowRight') ? 1 : 0); this.st += clamp(kx - this.st, -dt * (kx ? 9 : 12), dt * (kx ? 9 : 12)); steer = this.st; if (dn('KeyW', 'ArrowUp')) gas = 1; if (dn('KeyS', 'ArrowDown')) brake = 1; if (dn('Space')) hand = 1;
    if (dn('KeyQ')) this.orbit += dt * 1.6; if (dn('KeyE')) this.orbit -= dt * 1.6;
    // mouse: hold left to drive toward the pointer, right for the handbrake
    if ((this.m.l || (this.kind === 'mouse' && this.m.r)) && aim) { const dx = aim.x - car.x, dz = aim.z - car.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), vd = Math.atan2(car.vx, car.vz), w = car.fwd > 0 ? smooth(4, 9, car.speed) * .72 : 0; const e = wrapPi(a - car.yaw) * (1 - w) + wrapPi(a - vd) * w; steer = clamp(e * 2.3, -1, 1); if (this.m.l) gas = clamp((d - 2) / 11, .35, 1); }
    if (this.m.r) hand = 1;
    const t = this.t, want = t.on ? clamp((t.x0 - t.x) / 58, -1, 1) : 0; this.ts += clamp(want - this.ts, -dt * 12, dt * 12);
    if (this.kind === 'touch') { steer = Math.sign(this.ts) * Math.pow(Math.abs(this.ts), 1.2); if (t.on && !t.brake) gas = 1; if (t.brake) brake = 1; if (t.hand) hand = 1; }
    let pad = null; try { for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g && g.connected && (!pad || g.mapping === 'standard')) pad = g; } catch { /* blocked by the page host */ } this.pad = pad;
    if (pad) { const ax = i => { const v = pad.axes[i] || 0, d = .11; return Math.abs(v) < d ? 0 : (Math.abs(v) - d) / (1 - d) * Math.sign(v); }, b = i => pad.buttons[i] ? pad.buttons[i].value : 0; const sx = ax(0), act = Math.abs(sx) > .05 || b(6) > .05 || b(7) > .05 || pad.buttons.some(q => q.pressed); if (act) this.set('pad');
      if (this.kind === 'pad') { steer = -Math.sign(sx) * Math.pow(Math.abs(sx), 1.35); gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); hand = Math.max(hand, b(0), b(5), b(1)); this.orbit -= ax(2) * dt * 2.2; this.zoom = clamp(this.zoom * Math.exp(ax(3) * dt * 1.1), .5, 1.9); }
      const names = { 0: 'PadA', 2: 'PadX', 3: 'PadY', 4: 'PadLB', 8: 'PadBack', 9: 'PadStart', 12: 'PadUp', 13: 'PadDown', 14: 'PadLeft', 15: 'PadRight' }; for (const i in names) { const p = !!(pad.buttons[i] && pad.buttons[i].pressed); if (p && !this.pads[i]) { this.fire('any'); this.fire(names[i]); } this.pads[i] = p; } }
    o.steer = steer; o.gas = gas; o.brake = brake; o.hand = hand; return o;
  }
}
