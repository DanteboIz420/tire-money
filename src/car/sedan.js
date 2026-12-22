import * as THREE from 'three';
import { curve, smooth, lerp } from '../util.js';
import { smax, smin } from './shell.js';
import { MAT } from '../gfx/builder.js';

// ---------- car three: wide four-door with tall twin grilles, a carbon hood and yellow running lights ----------
export function sedan({ POLY, side, cockpit }) {
  const H0 = curve([[-2.42, .82], [-2.34, 1.035], [-2.2, 1.065], [-1.8, 1.06], [-1.4, 1.035], [-.9, .975], [0, .95], [.85, .955], [1.1, .95], [1.5, .915], [1.85, .865], [2.08, .815], [2.22, .755], [2.32, .62]]);
  const HF = curve([[-2.42, .82], [-2.32, 1.0], [-2.1, 1.035], [-1.75, 1.05], [-1.38, 1.05], [-.9, 1.0], [-.2, .96], [.6, .96], [1.05, .985], [1.42, .98], [1.75, .93], [2.0, .855], [2.18, .755], [2.32, .60]]);
  const W0 = curve([[-2.42, .82], [-2.25, .885], [-1.85, .93], [-1.38, .945], [-.75, .895], [.1, .885], [.8, .90], [1.42, .93], [1.85, .90], [2.1, .845], [2.32, .72]]);
  const HC = curve([[-2.2, .70], [-2.08, .90], [-1.9, 1.03], [-1.68, 1.13], [-1.3, 1.285], [-.95, 1.39], [-.5, 1.445], [-.1, 1.452], [.14, 1.428], [.34, 1.362], [.66, 1.185], [.96, 1.01], [1.08, .90], [1.18, .70]]);
  const TP = curve([[-1.95, .82], [-1.3, .94], [-.6, 1], [.4, 1], [.95, .97]]);
  const ax = [{ z: 1.42, y: .36, R: .402, Ro: .59, W: .99 }, { z: -1.38, y: .367, R: .408, Ro: .64, W: 1.04 }];
  const f = (x, y, z) => {
    x = Math.abs(x);
    const bl = smooth(.50, .78, x); let top = lerp(H0(z), HF(z), bl) - .030 * x * x * (1 - bl);
    if (z > .9) { const w = .30 - (z - 1.0) * .085; top += .020 * (smooth(w - .05, w, x) - smooth(w + .13, w + .20, x)) * smooth(.95, 1.2, z) * smooth(2.12, 1.85, z); } // twin ridges running down the hood
    const up = Math.max(0, y - .66), dn = Math.max(0, .40 - y);
    let W = W0(z) - up * up * .62 - dn * dn * .35 - .022 * Math.exp(-(((y - .52) / .12) ** 2)) * smooth(1.0, .5, Math.abs(z)) + .010 * Math.exp(-(((y - .80) / .045) ** 2)) * smooth(2.0, 1.4, Math.abs(z));
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); if (r < a.Ro) { const t = smooth(a.Ro, a.R + .01, r); W = Math.max(W, lerp(W, a.W - up * up * .5, t)); } }
    let d = smax(y - top, x - W, .06);
    d = smax(d, z - (2.35 - .27 * x * x - .42 * (y - .46) * (y - .46)), .055); d = smax(d, -2.43 + .10 * x * x + .30 * (y - .64) * (y - .64) - z, .045);
    d = smax(d, (z < -1.7 ? .14 + (-1.7 - z) * .16 : .14) - y, .04);
    const zz = z > 0 ? z + .22 * x * x / .42 : z - .13 * x * x / .42;
    const cab = smax(y - HC(zz) + .055 * x * x / .42, x - (.805 - (y - .97) * .47) * TP(z), .075); d = smin(d, smax(cab, .80 - y, .02), .03);
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); d = Math.max(d, -Math.max(r - a.R, .58 - x)); }
    return d;
  };
  const region = POLY + /* glsl */`
  float sg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,e=b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
  float hexa(vec2 p,vec2 c){ vec2 q=p-c; q.x-=q.y*.55; float w=.040; // running light: a slanted, open-topped hexagon
    float d=sg(q,vec2(-w,.026),vec2(-w-.008,.0)); d=min(d,sg(q,vec2(-w-.008,.0),vec2(-w+.010,-.024))); d=min(d,sg(q,vec2(-w+.010,-.024),vec2(w,-.024))); return min(d,sg(q,vec2(w,-.024),vec2(w+.020,.004))); }
  vec3 weave(vec2 q,vec3 c){ q*=42.; float w=max(fwidth(q.x),fwidth(q.y)); vec2 i=floor(q); float t=mod(i.x+i.y,4.)<2.?1.:0.; return c*(1.+(t-.5)*.62*smoothstep(.75,.25,w)); }
  void carRegion(vec3 p,vec3 n,inout vec3 alb,inout float id,inout int mat,inout float win,inout vec3 glow,inout float lw){
    float ax=abs(p.x); alb=uPaint; ID(1.); mat=1; vec2 s=p.zy; vec3 blk=vec3(.085,.085,.11), gls=vec3(.045,.045,.06);
    vec2 cF=s-vec2(1.42,.36), cR=s-vec2(-1.38,.367); float rf=length(cF), rr=length(cR);
    if((rf<.405||rr<.411)&&ax<.95&&(abs(n.x)>.9&&ax<.63||dot(n.zy,rf<rr?cF:cR)<0.)){ alb=vec3(.07,.07,.09); mat=0; ID(30.); return; }
    if((rf<.419||rr<.425)&&ax>.6||p.y<.155){ alb=blk; mat=0; ID(31.); return; } // black lip keeps the arch edge crisp
    if(p.y>.93){
      vec2 A[6]=vec2[6](vec2(.735,1.005),vec2(.315,1.262),vec2(.08,1.336),vec2(-.255,1.354),vec2(-.290,1.005),vec2(-.290,1.005));
      vec2 B[6]=vec2[6](vec2(-.350,1.007),vec2(-.315,1.354),vec2(-.68,1.332),vec2(-1.04,1.248),vec2(-1.345,1.130),vec2(-1.195,1.022));
      float d=9., k=1.; if(ax>.42&&abs(n.x)>.42){ k=2.; d=min(sdP(s,A),sdP(s,B))-.004; if(p.z<-.9) d=max(d,.013-abs(p.z+1.005+(p.y-1.03)*.12)); }
      if(p.z>.14&&n.z>.18){ float e=max(max(ax-(.640-(p.y-1.0)*.40),1.012-p.y),p.y-1.362); if(e<d){ d=e; k=1.; } }
      if(p.z<-.90&&n.y>.2&&abs(n.x)<.6){ float e=bx(vec2(p.x*(1.+(p.y-1.2)*.75),p.y),vec2(0.,1.235),vec2(.545,.122),.04); if(e<d){ d=e; k=2.; } }
      if(d<0.){ win=k; ID(20.); mat=0; return; } if(d<.022){ alb=blk; mat=0; ID(21.); return; }
      if(n.y>.60&&p.y>1.33&&p.z<.34&&p.z>-1.06){ alb=weave(p.xz,uTrim); ID(22.); }
    }
    float nose=2.055-ax*ax*.30, uf=ax+.60*max(0.,2.15-p.z);
    vec2 D[6]=vec2[6](vec2(.800,1.004),vec2(.865,.66),vec2(.835,.262),vec2(-.285,.262),vec2(-.318,.62),vec2(-.318,1.004));
    vec2 E[6]=vec2[6](vec2(-.318,1.004),vec2(-.318,.62),vec2(-.285,.262),vec2(-.80,.262),vec2(-.985,.66),vec2(-1.10,1.004));
    if(ax>.6&&abs(n.x)>.45){ if(sdP(s,D)<0.) ID(2.); else if(sdP(s,E)<0.) ID(5.); }
    if(n.y>.35&&p.z>1.03&&p.z<nose&&ax<.765-(p.z-1.03)*.115){ alb=weave(p.xz,uTrim); ID(3.); if(ax<.262-(p.z-1.0)*.085) ID(32.);
      vec2 h=vec2(ax,p.z); float v=bx(vec2(h.x-(.335-(h.y-1.5)*.085),h.y),vec2(0.,1.53),vec2(.030,.200),.028); if(v<0.){ alb=gls; mat=0; ID(23.); }
      if(ax<.012&&p.z>1.75) alb*=.7; }
    if(p.y<.640&&p.z>1.72&&ax>.40) ID(4.);
    if(p.z<-1.66&&ax<.72-max(0.,p.z+2.2)*.02&&n.y>.5) ID(7.);
    if(p.z<-2.2&&p.y>.715&&ax<.72) ID(7.);
    if(p.y<.700&&p.z<-1.80) ID(10.);
    if(p.y<.275&&abs(p.z)<.90){ alb=blk; ID(11.); }
    { vec2 g=vec2(p.z-.915-(p.y-.72)*.10,p.y-.725); if(ax>.8&&abs(g.x)<.036-.018*smoothstep(-.05,-.11,g.y)&&abs(g.y)<.105){ alb=gls; mat=0; ID(9.); if(abs(g.x)<.008&&abs(g.y)<.07){ alb=vec3(.55,.57,.60); ID(29.);} } } // fender gill
    if(p.x<-.7&&abs(n.x)>.4){ float c=bx(s,vec2(-1.60,.905),vec2(.085,.070),.03); if(c<0.) ID(8.); } // fuel flap
    if(p.z>1.60&&n.z>.08){
      // twin grilles: tall, leaning outward at the top, one dark mass with heavy slats
      vec2 K[6]=vec2[6](vec2(.034,.745),vec2(.235,.752),vec2(.338,.675),vec2(.318,.420),vec2(.235,.312),vec2(.034,.312));
      float g=sdP(vec2(ax,p.y),K);
      if(p.z>1.95&&ax<.40&&g<.024){ alb=blk; mat=0; ID(13.); if(g<0.){ alb=vec3(.035,.035,.05); mat=0; ID(12.); float k=fract((p.y-.312)*8.2); if(k<.30&&g<-.012){ alb=vec3(.15,.15,.18); ID(24.); } } }
      if(p.z>1.95&&ax<.036&&p.y>.30&&p.y<.752){ alb=blk; mat=0; ID(13.); }
      vec2 J[6]=vec2[6](vec2(.430,.225),vec2(.470,.345),vec2(.590,.455),vec2(.770,.452),vec2(.800,.330),vec2(.790,.225));
      float j=sdP(vec2(ax,p.y),J); if(j<0.){ alb=gls; mat=0; ID(14.); if(abs(p.y-.335)<.012&&j<-.02){ alb=vec3(.16,.16,.19); ID(25.);} } else if(j<.014){ alb=blk; mat=0; ID(26.); }
      if(abs(uf-.905-(p.y-.4)*.10)<.019&&p.y>.20&&p.y<.585){ alb=gls; mat=0; ID(27.); } // corner blade
      if(p.y<.205){ alb=blk; ID(28.); }
      // smoked headlights, drawn-on yellow hexagons
      vec2 L[6]=vec2[6](vec2(.415,.690),vec2(.640,.672),vec2(.900,.716),vec2(1.035,.812),vec2(.740,.790),vec2(.430,.758));
      vec2 q=vec2(ax<.6?ax:mix(ax,uf,smoothstep(.6,.85,ax)),p.y); float d=sdP(q,L);
      if(d<0.){ alb=vec3(.10,.11,.15); mat=0; ID(15.); float a=min(hexa(q,vec2(.545,.722)),hexa(q,vec2(.735,.738)));
        if(a<.036) alb=vec3(.34,.31,.14); if(a<.0150){ alb=vec3(1.,.90,.16); glow+=vec3(1.,.78,.08)*(.42+uHead*.9); ID(17.); }
        float b=min(length((q-vec2(.548,.724))*vec2(.8,1.)),length((q-vec2(.742,.741))*vec2(.8,1.))); if(b<.013){ alb=vec3(.92,.96,1.); glow+=vec3(1.,.96,.86)*uHead*1.2; } }
      else if(d<.012){ alb=blk; mat=0; ID(16.); }
      if(length(vec2(p.x,(p.z-2.115)*1.05))<.036&&n.y>.3){ alb=vec3(.93,.93,.95); mat=2; ID(19.); if(length(vec2(p.x,(p.z-2.115)*1.05))<.022) alb=vec3(.86,.16,.22); } }
    if(p.z<-1.95&&p.y>.74&&p.y<1.02){ // rear lamps wrap around the corner; a bright L sits inside a smoked lens
      float u=ax+.55*max(0.,p.z+2.31); vec2 q=vec2(u,p.y);
      vec2 T[6]=vec2[6](vec2(.440,.822),vec2(.440,.888),vec2(.700,.945),vec2(1.010,.968),vec2(.985,.868),vec2(.760,.812)); float d=sdP(q,T);
      if(d<0.&&(n.z<-.12||abs(n.x)>.5)){ alb=vec3(.34,.035,.06); mat=0; ID(18.); float a=min(sg(q,vec2(.475,.850),vec2(.800,.862)),sg(q,vec2(.800,.862),vec2(.925,.925))); a=min(a,sg(q,vec2(.70,.918),vec2(.90,.940))+.006);
        if(a<.017){ alb=vec3(1.,.17,.16); ID(33.); glow+=vec3(1.,.07,.07)*(.06+uBrake*1.35+uHead*.45); } } else if(d<.012&&d>0.){ alb=blk; mat=0; ID(34.); } }
    if(p.z<-2.0&&n.z<-.2){
      float e=.345+.135*smoothstep(.62,.80,ax); if(p.y<e&&ax<.86){ alb=weave(p.xy,uTrim*.9); ID(35.); if(p.y<e-.045&&ax<.74){ alb=gls; mat=0; ID(36.); } }
      if(abs(ax-.800-(p.y-.55)*.10)<.012&&p.y>.50&&p.y<.69){ alb=gls; mat=0; ID(37.); }
      if(bx(p.xy,vec2(0.,.815),vec2(.285,.085),.02)<0.) ID(38.); }
  }`;
  const W = { silver: 0xe4e6ea, white: 0xf6f4ee, black: 0x2b2b32, bronze: 0xb98a4a };
  return {
    name: 'BARON', sub: 'four doors, big nostrils, no regrets', f, region, min: [-1.12, .06, -2.52], max: [1.12, 1.53, 2.42],
    axF: 1.42, axR: -1.38, trF: .840, trR: .875, rF: .362, rR: .369, wF: .27, wR: .32, pipes: [.55, -2.46], headY: .73, headZ: 2.2, rim: .79, tint: true,
    paints: [
      { n: 'Storm grey', a: 0x9db0bc, b: 0x9db0bc, t: 0x20242f, w: W.silver }, { n: 'Pearl', a: 0xf0eee7, b: 0xf0eee7, t: 0x20242f, w: W.white }, { n: 'Ice, black wheels', a: 0xe9eef2, b: 0xe9eef2, t: 0x20242f, w: W.black },
      { n: 'Island green', a: 0x1f8a63, b: 0x1f8a63, t: 0x20242f, w: W.bronze }, { n: 'Harbour blue', a: 0x2f62bd, b: 0x2f62bd, t: 0x20242f, w: W.silver }, { n: 'Acid', a: 0xdde04a, b: 0xdde04a, t: 0x20242f, w: W.black },
    ],
    wheel: { spokes: 5, style: 'fork', col: W.silver, dish: .055, text: 'NO GRIP' }, caliper: 0xd8283a,
    build(b) {
      const K = 0x222228, S = 0x4a4a54;
      // front splitter with a second blade above it
      b.push(0, .135, 0, 0, Math.PI / 2); b.extrude([[-.97, 1.86], [-.925, 2.13], [-.66, 2.36], [-.30, 2.42], [.30, 2.42], [.66, 2.36], [.925, 2.13], [.97, 1.86]], -.015, .015, K, 0, { id: 41, lw: 2 }); b.pop();
      for (const q of [-1, 1]) {
        b.box(q * .952, .115, .02, .13, .04, 1.92, K, 0, { id: 42, lw: 1 }); b.push(q * .985, .13, -.82, 0, .10); b.box(0, 0, 0, .020, .115, .28, K, 0, { id: 49, lw: 1, taper: .004 }); b.pop();
        b.push(q * .945, 1.065, .60, q * -.14); b.sphere(0, .012, 0, .106, K, MAT.PAINT, { id: 43, lw: 2, seg: 16, s: [1.22, .66, .62] }); b.pop(); b.tube([q * .77, 1.01, .62], [q * .90, 1.055, .60], .026, K, 0, { seg: 6, id: 44, lw: .8, r1: .034 });
        for (const z of [-.13, -.86]) { const X = side(f, z, .845); b.box(q * (X + .004), .835, z, .020, .024, .165, 0xffffff, MAT.PAINT, { id: 45, lw: 1 }); }
        for (const e of [.47, .635]) { b.tube([q * e, .285, -2.20], [q * e, .290, -2.415], .055, S, MAT.METAL, { seg: 16, id: 46, lw: 1 }); b.cyl(q * e, .290, -2.418, .043, .043, .008, 0x0d0d10, 0, { rx: Math.PI / 2, id: 47, lw: .5, seg: 14 }); }
        for (let i = 0; i < 2; i++) b.box(q * (.12 + i * .15), .195, -2.27, .014, .13, .26, K, 0, { id: 58, lw: 1 });
        b.tube([q * .12 + (q > 0 ? .10 : -.06), .985, .955], [q * .12 + (q > 0 ? .46 : .32), 1.075, .775], .010, K, 0, { seg: 5, id: 50, lw: .4 });
      }
      b.box(0, .765, -2.445, .46, .115, .02, 0xf3efe2, 0, { id: 51, lw: 1 }); b.box(0, .80, -2.458, .32, .045, .006, 0x24242a, 0, { id: 52, lw: 0 });
      // ducktail: a thin carbon lip that rises toward the corners
      const n = 28, P = [], I = [], ring = 5; for (let i = 0; i <= n; i++) { const x = lerp(-.755, .755, i / n), u = Math.abs(x) / .755, z = -2.36 + .10 * x * x, y = 1.045 - .035 * x * x - .03 * smooth(.8, 1, u), h = (.052 + .030 * smooth(.25, .85, u)) * (1 - .75 * smooth(.90, 1, u));
        for (const [dz, dy] of [[.17, .004], [.07, h * .42], [-.065, h], [-.072, h - .016], [.03, -.012]]) P.push(x, y + dy, z + dz); if (i < n) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, c = a + ring; I.push(a, a + 1, c, c, a + 1, c + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal.array; let sgn = 0; for (let i = 0; i <= n; i++) sgn += N[(i * ring + 1) * 3 + 1]; if (sgn < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; for (let i = 0; i < N.length; i++) N[i] *= -1; }
      b.raw(P, N, null, I, K, MAT.PAINT, 53, 2);
      b.push(0, 1.415, -.90, Math.PI / 2); b.extrude([[-.10, -.03], [.10, -.05], [.085, .035], [.045, .040]], -.016, .016, K, 0, { id: 59, lw: 1 }); b.pop(); // shark fin
      cockpit(b, { dash: .80, seatZ: -.10, cage: null, roof: 1.33, back: -1.20, seat: 0xd2773a, drop: -.37, rear: true });
    },
  };
}
