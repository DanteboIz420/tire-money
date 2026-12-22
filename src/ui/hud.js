const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
const money = v => '$' + Math.round(v).toLocaleString('en-US');
const KEYS = {
  keys: [['W A S D', 'drive'], ['Space', 'handbrake'], ['Q E', 'turn camera'], ['V', 'swap car'], ['C', 'paint'], ['T', 'time of day'], ['M', 'music'], ['R', 'reset'], ['Esc', 'pause']],
  mouse: [['Hold left', 'drive to pointer'], ['Hold right', 'handbrake'], ['Wheel', 'zoom'], ['Drag middle', 'turn camera'], ['V', 'swap car'], ['C', 'paint'], ['T', 'time of day'], ['Esc', 'pause']],
  touch: [['Left thumb', 'steer and go'], ['Right thumb', 'handbrake'], ['Pause', 'cars, paint']],
  pad: [['RT LT', 'gas, brake'], ['Left stick', 'steer'], ['A or RB', 'handbrake'], ['Right stick', 'camera'], ['Y', 'swap car'], ['X', 'paint'], ['LB', 'time of day'], ['View', 'reset'], ['Menu', 'pause']],
};
const RING = 2 * Math.PI * 9;
export class Hud {
  constructor(root) {
    this.root = root; root.append(this.play = el('div', 'play'), this.title = el('main', 'title'));
    this.play.append(this.thread = el('div', 'thread'), this.live = el('div', 'live', '<b></b><i></i>'), this.tot = el('div', 'tot', '<span>burned so far</span><strong>$0</strong><em></em>'), this.car = el('div', 'car', `<div class="tires"><button class="x">[ <b>4x</b> ]</button>${'<svg viewBox="0 0 24 24"><circle class="bg" cx="12" cy="12" r="9"/><circle class="fg" cx="12" cy="12" r="9"/></svg>'.repeat(4)}</div><div class="spd"><b>0</b> km/h</div>`), this.toastEl = el('div', 'toast'), this.touch = el('div', 'thumbs', '<div class="steer"><span class="track"><b></b><em>steer and go</em></span></div><button class="br">brake</button><button class="hb">hand<br>brake</button><button class="pz" aria-label="Pause"><i></i><i></i></button>'));
    this.thread.setAttribute('aria-live', 'polite'); this.lb = this.live.querySelector('b'); this.li = this.live.querySelector('i'); this.ts = this.tot.querySelector('strong'); this.te = this.tot.querySelector('em'); this.sp = this.car.querySelector('.spd b'); this.fg = [...this.car.querySelectorAll('.fg')]; this.shown = 0; this.lv = 0;
    this.title.innerHTML = `<div class="chat"><p class="b them">you up?</p><p class="b them">roundabout's empty</p><button class="b me" id="go">omw</button></div><div class="word"><h1>TIRE<br>MONEY</h1><p>Three roundabouts, one container yard and no speed cameras. Go sideways until the tires are gone, then buy more.</p></div><div class="pick"><div class="row"><button id="pc" aria-label="Previous car">&#8592;</button><div><strong id="cn"></strong><span id="cs"></span></div><button id="nc" aria-label="Next car">&#8594;</button></div><div class="row2"><button id="pt"></button><button id="td"></button></div><div class="row2 more"><button id="mu">Music on</button><button id="rs">Restart</button></div></div><ul class="keys"></ul>`;
    this.q = id => this.title.querySelector('#' + id); this.keysEl = this.title.querySelector('.keys');
  }
  keys(kind) { document.body.classList.toggle('touch', kind === 'touch'); this.keysEl.innerHTML = KEYS[kind].map(([a, b]) => `<li><kbd>${a}</kbd>${b}</li>`).join(''); this.q('go').textContent = this.paused ? 'back to it' : kind === 'touch' ? 'omw (tap)' : kind === 'pad' ? 'omw (press A)' : kind === 'mouse' ? 'omw (click)' : 'omw (press Enter)'; }
  carInfo(s, paint, mood) { this.q('cn').textContent = s.name; this.q('cs').textContent = s.sub; this.q('pt').textContent = paint; this.q('td').textContent = mood; }
  show(t, paused) { this.paused = paused; const m = this.title.querySelectorAll('.chat .them'); m[0].textContent = paused ? "where'd you go" : 'you up?'; m[1].textContent = paused ? "engine's still warm" : "roundabout's empty"; document.body.classList.toggle('titled', t); document.body.classList.toggle('paused', !!paused); if (t && !document.body.classList.contains('touch')) requestAnimationFrame(() => this.q('go').focus({ preventScroll: true })); else document.activeElement && document.activeElement.blur(); }
  gone() { this.root.innerHTML = '<main class="nope"><p class="b them">the smoke was too much for your graphics</p><button class="b me">try again, lighter</button></main>'; this.root.querySelector('button').onclick = () => location.reload(); }
  say(who, text) { const b = el('p', 'b ' + who); b.textContent = text; this.thread.append(b); while (this.thread.children.length > 4) this.thread.firstChild.remove(); setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 400); }, 5200 + text.length * 40); if (this.onSay) this.onSay(who); }
  red(t) { const b = el('p', 'b red'); b.textContent = t; this.thread.append(b); while (this.thread.children.length > 4) this.thread.firstChild.remove(); setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 400); }, 5200); }
  toast(t) { this.toastEl.textContent = t; this.toastEl.classList.remove('on'); void this.toastEl.offsetWidth; this.toastEl.classList.add('on'); }
  update(dt, s, p, sx, sy) {
    const on = s.on && s.pend > 25; if (on !== this.was) { this.live.classList.toggle('on', on); if (!on && this.was) this.live.classList.add('sent'); if (on) this.live.classList.remove('sent'); this.was = on; }
    if (on) { this.lb.textContent = money(s.pend); const t = (s.mult > 1 ? 'x' + s.mult : '') + (s.angle ? '  ' + Math.round(s.angle) + '°' : ''); if (t !== this.lt) this.li.textContent = this.lt = t; this.live.dataset.m = s.mult; } this.live.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
    if (s.total !== this.shown) { const d = s.total - this.shown; this.shown = Math.abs(d) < 2 ? s.total : this.shown + d * Math.min(1, dt * 7); this.ts.textContent = money(this.shown); this.te.textContent = s.best > s.total ? 'best ' + money(s.best) : 'personal best'; }
    const v = Math.round(p.speed * 3.6); if (v !== this.v) this.sp.textContent = this.v = v; const w = 1 - s.wear; if (Math.abs(w - this.lv) > .004) { this.lv = w; this.fg.forEach(f => { f.style.strokeDasharray = `${RING * w} ${RING}`; }); this.car.classList.toggle('low', w < .22); }
  }
  mult(m) { this.live.classList.remove('bump'); void this.live.offsetWidth; this.live.classList.add('bump'); }
}
