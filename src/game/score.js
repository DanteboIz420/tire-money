import { clamp, smooth, wrapPi, TAU } from '../util.js';
import { RB } from '../world/layout.js';

const pick = (a, last) => { let i, n = 0; do i = (Math.random() * a.length) | 0; while (a[i] === last.v && n++ < 6); last.v = a[i]; return a[i]; };
const L = {
  hello: [['them', 'you up?'], ['me', 'always'], ['them', "roundabout's empty"], ['me', 'omw']],
  small: ['ok ok', 'warming up?', 'cute', 'my nan does that in a Micra', 'more'],
  good: ['CLEAN', 'okayyy', 'saw that from the balcony', 'neighbours are clapping. or yelling', 'do that again', 'the smoke though'],
  big: ['BRO', "WHAT WAS THAT", 'framing this one', "you're paying for those tires right", 'they felt that in the next town', 'NO WAY!!!!'],
  huge: ['call the fire brigade', 'the island has weather now', "I can't see my house", 'retire. right now. on top.'],
  crash: ['ouch', 'that wall was there yesterday too', 'it buffs out', 'was that the good bumper', "didn't see anything"],
  lap: ['full lap sideways!!', "you know it goes straight too right", "that's a whole circle"],
  cone: ['cones have families', 'that one was load-bearing', 'council wants a word'],
  tires: ['where the f*ck you spend all your money bro', 'again??', 'the tire guy bought a boat', 'you could have had a holiday', 'have you tried driving forwards'],
  near: ['missed it by a coat of paint', 'close one', 'my heart'],
  idle: ['fall asleep?', 'hello??', 'the kettle is louder than you'],
};
export class Score {
  constructor(say) { this.say = say; this.total = 0; try { this.best = +localStorage.getItem('tire-money-best') || 0; } catch { this.best = 0; } this.reset(); this.last = {}; this.cool = 0; this.idle = 0; this.sets = 0; this.wear = 0; }
  reset() { this.pend = 0; this.mult = 1; this.t = 0; this.grace = 0; this.on = false; this.lap = 0; this.lapA = null; this.nearT = 0; }
  line(k, who = 'them', force) { if (this.cool > 0 && !force) return; this.cool = 2.6; this.say(who, pick(L[k], this.last[k] = this.last[k] || {})); }
  update(dt, p, slip) {
    const ang = Math.abs(p.beta) * 57.3, d = ang > 12 && ang < 125 && p.speed > 5.5 && p.fwd > -3; this.cool -= dt; this.nearT -= dt; let ev = null; this.angle = d ? ang : 0;
    if (d) { this.t += dt; this.grace = 1.35; this.on = true; const m = Math.min(8, 1 + Math.floor(this.t / 2.2)); if (m > this.mult) { this.mult = m; ev = 'mult'; } this.pend += smooth(10, 45, ang) * p.speed * dt * 3.1 * this.mult; this.idle = 0; }
    else if (this.on) { this.grace -= dt; if (this.grace <= 0) { ev = 'bank'; const v = this.bank(); this.on = false; if (v > 60) this.line(v > 6000 ? 'huge' : v > 2200 ? 'big' : v > 600 ? 'good' : 'small', 'them'); } }
    else { this.idle += dt; if (this.idle > 24 && p.speed < 1) { this.line('idle'); this.idle = -30; } }
    // whole laps of a roundabout without straightening up
    const c = RB.find(c => { const r = Math.hypot(p.x - c.x, p.z - c.z); return r > c.ri - 1 && r < c.ro + 2; }); if (this.on && c) { const a = Math.atan2(p.x - c.x, p.z - c.z); if (this.lapC === c && this.lapA !== null) this.lap += wrapPi(a - this.lapA); else this.lap = 0; this.lapA = a; this.lapC = c; if (Math.abs(this.lap) > TAU) { this.lap = 0; this.pend += 400 * this.mult; ev = 'lap'; this.line('lap', 'them', true); } } else { this.lapA = null; this.lap = 0; }
    this.wear += slip * dt * .0135; if (this.wear >= 1) { this.wear = 0; this.sets++; ev = 'tires'; }
    return ev;
  }
  bank() { const v = Math.round(this.pend); this.total += v; if (this.total > this.best) { this.best = this.total; try { localStorage.setItem('tire-money-best', this.total); } catch { /* storage blocked */ } } this.pend = 0; this.mult = 1; this.t = 0; return v; }
  crash(v) { if (v < 3.5) return false; const lost = this.pend; this.pend = 0; this.mult = 1; this.t = 0; this.on = false; if (v > 5) this.line('crash', 'them', lost > 200); return true; }
}
