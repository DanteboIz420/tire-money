import * as THREE from 'three';
import { curve, smooth, lerp, TAU } from '../util.js';
import { smax, smin, meshShell } from './shell.js';
import { Builder, MAT } from '../gfx/builder.js';
import { toon } from '../gfx/toon.js';
import { wheelGeo, caliperGeo, person } from './parts.js';
import { sedan } from './sedan.js';
import { Q } from '../gfx/quality.js';

const POLY = /* glsl */`
float sdP(vec2 p, vec2 v[6]){ float d=1e9,s=1.; for(int i=0,j=5;i<6;j=i,i++){ vec2 e=v[j]-v[i],w=p-v[i]; vec2 b=w-e*clamp(dot(w,e)/max(dot(e,e),1e-7),0.,1.); d=min(d,dot(b,b));
  bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s=-s; } return s*sqrt(d); }
float bx(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
#define ID(k) id=vSeed+k
`;

// ---------- car one: rear-engined widebody ----------
function boxer() {
  const H0 = curve([[-2.14, .60], [-2.0, .71], [-1.8, .79], [-1.2, .86], [-.6, .88], [.7, .865], [.9, .84], [1.3, .765], [1.7, .665], [1.92, .565], [2.04, .46]]);
  const HF = curve([[-2.14, .60], [-1.95, .74], [-1.55, .86], [-1.14, .915], [-.6, .90], [0, .885], [.6, .885], [.9, .895], [1.2, .885], [1.5, .845], [1.75, .77], [1.92, .64], [2.04, .48]]);
  const W0 = curve([[-2.14, .70], [-1.9, .80], [-1.5, .86], [-1.1, .88], [-.5, .835], [.3, .815], [.8, .825], [1.15, .835], [1.6, .80], [1.85, .735], [2.04, .56]]);
  const HC = curve([[-2.0, .60], [-1.95, .70], [-1.75, .80], [-1.5, .905], [-1.15, 1.035], [-.8, 1.155], [-.45, 1.232], [-.15, 1.25], [.1, 1.228], [.26, 1.178], [.5, 1.04], [.72, .905], [.82, .83], [.92, .60]]);
  const TP = curve([[-1.8, .70], [-1.0, .90], [-.3, 1], [.3, 1], [.8, .95]]);
  const ax = [{ z: 1.14, y: .325, R: .365, Ro: .535, W: .935 }, { z: -1.14, y: .33, R: .375, Ro: .575, W: 1.0 }];
  const f = (x, y, z) => {
    x = Math.abs(x);
    const bl = smooth(.36, .62, x), top = lerp(H0(z), HF(z), bl) - .05 * x * x * (1 - bl);
    const up = Math.max(0, y - .52), dn = Math.max(0, .42 - y); let W = W0(z) - up * up * .52 - dn * dn * .55;
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); if (r < a.Ro) { const t = smooth(a.Ro, a.R + .02, r); W = Math.max(W, lerp(W, a.W - up * up * .5, t)); } }
    let d = smax(y - top, x - W, .10);
    d = smax(d, z - (2.05 - .30 * x * x - .55 * (y - .37) * (y - .37)), .10); d = smax(d, -2.15 + .16 * x * x + .5 * (y - .52) * (y - .52) - z, .08);
    d = smax(d, (z > 1.5 ? .12 : z < -1.5 ? .14 + (-1.5 - z) * .16 : .12) - y, .05);
    { const px = x - .605, py = y - .715, pz = z - 1.865, l = py * .40 + pz * .9165, q = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - l * l)); const pod = smax(smax(q - .128, l, .02), -l - .42, .1); d = smin(d, pod, .06); }
    const zz = z > 0 ? z + .16 * x * x / .36 : z - .10 * x * x / .36;
    const cab = smax(y - HC(zz) + .075 * x * x / .36, x - (.715 - (y - .88) * .50) * TP(z), .10); d = smin(d, smax(cab, .7 - y, .02), .045);
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); d = Math.max(d, -Math.max(r - a.R, .52 - x)); }
    return d;
  };
  const region = POLY + /* glsl */`
  void carRegion(vec3 p,vec3 n,inout vec3 alb,inout float id,inout int mat,inout float win,inout vec3 glow,inout float lw){
    float ax=abs(p.x); alb=uPaint; ID(1.); mat=1; vec2 s=p.zy; vec3 blk=vec3(.10,.10,.125);
    vec2 cF=s-vec2(1.14,.325), cR=s-vec2(-1.14,.33); float rf=length(cF), rr=length(cR);
    if((rf<.368||rr<.378)&&ax<.90&&(abs(n.x)>.9&&ax<.56||dot(n.zy,rf<rr?cF:cR)<0.)){ alb=vec3(.07,.07,.09); mat=0; ID(30.); return; }
    if(p.y<.135){ alb=blk; mat=0; ID(31.); return; }
    if(p.y>.86){
      vec2 A[6]=vec2[6](vec2(.585,.918),vec2(.215,1.142),vec2(-.03,1.172),vec2(-.30,1.172),vec2(-.325,.918),vec2(-.325,.918));
      vec2 B[6]=vec2[6](vec2(-.385,.918),vec2(-.365,1.170),vec2(-.60,1.135),vec2(-.90,1.018),vec2(-1.09,.932),vec2(-1.05,.918));
      float d=9.; if(ax>.40&&abs(n.x)>.34) d=min(sdP(s,A),sdP(s,B))-.004;
      if(p.z>.12&&n.z>.18) d=min(d,max(max(ax-(.625-(p.y-.90)*.44),.925-p.y),p.y-1.158));
      if(p.z<-.52&&n.y>.2&&abs(n.x)<.62) d=min(d,bx(vec2(p.x*(1.+(p.y-1.07)*.9),p.y),vec2(0.,1.072),vec2(.47,.098),.05));
      if(d<0.){ win=1.; ID(20.); return; } if(d<.021){ alb=blk; mat=0; ID(21.); return; }
    }
    if(rf<.533&&ax>.60||rr<.573&&ax>.62){ alb=uPaint2; ID(rf<rr?5.:6.); }
    else {
      vec2 D[6]=vec2[6](vec2(.60,.900),vec2(.655,.62),vec2(.62,.235),vec2(-.40,.235),vec2(-.455,.62),vec2(-.35,.900));
      if(ax>.55&&abs(n.x)>.45&&sdP(s,D)<0.) ID(2.);
      if(n.y>.35&&p.z>.90&&p.z<1.80&&ax<.505-(p.z-.9)*.085) ID(3.);
      if(p.y<.505&&p.z>1.45) ID(4.);
      if(p.z<-1.24&&p.z>-1.98&&ax<.47&&n.y>.3&&p.y<1.0){ ID(7.); if(p.z<-1.36&&p.z>-1.66&&ax<.37){ alb=blk; mat=0; ID(8.+mod(floor(p.z*22.),2.)); } }
      if(p.y<.555&&p.z<-1.72) ID(10.);
      if(p.y<.20&&abs(p.z)<.62){ alb=blk; ID(11.);} }
    if(p.z>1.80&&n.z>.3){
      if(ax<.40&&p.y>.185&&p.y<.315){ alb=blk; mat=0; ID(12.+mod(floor(p.y*40.),2.)); }
      if(ax>.47&&ax<.66&&p.y>.20&&p.y<.30){ alb=vec3(.98,.93,.70); mat=0; ID(14.); glow+=alb*uHead*.6; }
      if(ax>.50&&ax<.72&&p.y>.395&&p.y<.462){ alb=vec3(1.,.52,.12); mat=0; ID(15.); }
    }
    vec3 q=vec3(ax,p.y,p.z)-vec3(.605,.715,1.865); float l=dot(q,vec3(0.,.40,.9165)); float r=length(q-l*vec3(0.,.40,.9165));
    if(l>-.022&&r<.135){ if(r>.108){ alb=vec3(.86,.87,.88); mat=2; ID(16.); } else { alb=mix(vec3(.74,.82,.86),vec3(.96,.98,.98),step(.0,q.y*.8+q.x*.6+.01)); if(r<.040) alb=vec3(1.); mat=0; ID(17.); glow+=vec3(1.,.93,.75)*uHead*(r<.075?1.3:.5); } }
    if(p.z<-1.86&&p.y>.575&&p.y<.690&&n.z<-.2){ float o=step(.40,ax); alb=mix(vec3(.50,.07,.09),vec3(.86,.10,.10),o); if(ax>.62) alb=vec3(1.,.50,.12); mat=0; ID(18.+o*.0+step(.62,ax)); glow+=vec3(1.,.08,.06)*o*step(ax,.62)*(uBrake*1.35+uHead*.25); }
    if(ax>.62&&abs(n.x)>.55&&mat==1){ float u=p.x>0.?-p.z:p.z; vec2 t=(vec2(u,p.y)-vec2(p.x>0.?-.62:.02,.30))/vec2(.60,.30); if(all(lessThan(abs(t-.5),vec2(.5)))){ vec4 k=texture(uDecal,vec2(t.x*.5,t.y*.5+.5)); alb=mix(alb,k.rgb,step(.5,k.a)); } }
  }`;
  return {
    name: 'BOXER', sub: 'widebody, rear engine, grandpa approved', f, region, min: [-1.06, .06, -2.25], max: [1.06, 1.32, 2.12],
    axF: 1.14, axR: -1.14, trF: .80, trR: .845, rF: .322, rR: .33, wF: .25, wR: .31, pipes: [.22, -2.3], headY: .72, headZ: 1.9,
    paints: [{ n: 'Fog grey', a: 0xb3c0ca, b: 0xeceae4, t: 0x26262c }, { n: 'Mint', a: 0x8fc9b0, b: 0x8fc9b0, t: 0x26262c }, { n: 'Signal orange', a: 0xf0702e, b: 0xf0702e, t: 0x26262c }, { n: 'Rose', a: 0xe58fa4, b: 0xf4ece2, t: 0x26262c }, { n: 'Midnight plum', a: 0x4b3b63, b: 0x4b3b63, t: 0x26262c }],
    wheel: { spokes: 5, style: 'fat', col: 0xa79a84, dish: .085, text: 'NO GRIP' },
    build(b, g) {
      const K = 0x222228, S = 0xdcdad4, Y = 0xf2a51f;
      b.push(0, .125, 0, 0, Math.PI / 2); b.extrude([[-.84, 1.60], [-.78, 1.95], [-.44, 2.13], [.44, 2.13], [.78, 1.95], [.84, 1.60]], -.014, .014, K, 0, { id: 41, lw: 2 }); b.pop();
      for (const q of [-1, 1]) {
        b.box(q * .855, .115, 0, .11, .055, 1.36, K, 0, { id: 42, lw: 1 });
        b.push(q * .80, .945, .47, q * -.22); b.sphere(0, .03, 0, .10, K, MAT.PAINT, { id: 43, lw: 2, seg: 12, s: [1.05, .62, .55] }); b.box(0, -.07, 0, .035, .08, .05, K, 0, { id: 44 }); b.pop();
        b.box(q * .842, .70, -.24, .02, .026, .16, K, 0, { id: 45, lw: 1 });
        b.tube([q * .22, .22, -2.02], [q * .22, .225, -2.26], .062, S, MAT.METAL, { seg: 16, id: 46, lw: 1 }); b.cyl(q * .22, .225, -2.262, .045, .045, .01, 0x0d0d10, 0, { rx: Math.PI / 2, id: 47, lw: .5, seg: 14 });
        // rivets on the bolt-on arches
        for (const [z, y, r, w, a0, a1] of [[1.14, .325, .505, .868, -.15, 3.3], [-1.14, .33, .545, .905, -.15, 3.3]]) for (let i = 0; i < 11; i++) { const a = lerp(a0, a1, i / 10), X = z + Math.cos(a) * r, Yy = y + Math.sin(a) * r; const px = side(f, X, Yy); if (px > .5) b.sphere(q * px, Yy, X, .0125, 0x33343c, 0, { id: 48, lw: 0, seg: 6 }); }
        b.tube([q * .56, .125, 2.02], [q * .52, .30, 1.99], .010, Y, 0, { seg: 6, id: 49, lw: .6 });
        b.tube([q * .10 + (q > 0 ? .06 : -.02), .895, .735], [q * .10 + (q > 0 ? .36 : .30), .985, .60], .010, K, 0, { seg: 5, id: 50, lw: .4 });
      }
      b.box(0, .36, -2.17, .42, .115, .02, 0xf3efe2, 0, { id: 51, lw: 1 }); b.box(0, .395, -2.183, .30, .045, .006, 0x24242a, 0, { id: 52, lw: 0 });
      // whale tail
      b.push(0, 0, 0, Math.PI / 2, 0, 0); const tail = [[1.42, .925], [1.70, .955], [2.02, .995], [2.20, 1.06], [2.235, 1.045], [2.06, .945], [1.80, .84], [1.5, .84]];
      b.extrude(tail, -.62, .62, 0xffffff, MAT.PAINT, { id: 53, lw: 2 }); b.pop(); g.tail = 53;
      b.box(0, .958, -1.71, .70, .012, .22, K, 0, { id: 54, lw: 1 });
      // spare set strapped to a rack over the engine lid
      const rk = (a, c) => b.tube(a, c, .014, K, 0, { seg: 6, id: 55, lw: .8 });
      for (const q of [-1, 1]) { rk([q * .50, .93, -1.58], [q * .50, 1.12, -1.60]); rk([q * .50, 1.02, -.95], [q * .50, 1.12, -.97]); rk([q * .50, 1.12, -.92], [q * .50, 1.12, -1.66]); }
      rk([-.50, 1.12, -.95], [.50, 1.12, -.95]); rk([-.50, 1.12, -1.6], [.50, 1.12, -1.6]); rk([-.5, 1.12, -1.28], [.5, 1.12, -1.28]);
      const spare = wheelGeo({ R: .31, w: .24, spokes: 5, style: 'fat', col: 0xa79a84, dish: .06 });
      for (const q of [-1, 1]) { b.push(q * .135, 1.435, -1.28, 0, 0, q > 0 ? -Math.PI / 2 : Math.PI / 2); for (const k of ['tyre', 'spokes']) copyGeo(b, spare[k], 60); b.pop(); }
      for (const q of [-1, 1]) { const zc = -1.28, yc = 1.435, R = .322; let pr = null; for (let i = 0; i <= 16; i++) { const a = lerp(-.55, Math.PI + .55, i / 16), P = [q * .135, yc + Math.sin(a) * R, zc + Math.cos(a) * R]; if (pr) b.tube(pr, P, .017, Y, 0, { seg: 5, id: 57, lw: .7 }); pr = P; } b.tube(pr, [q * .135, 1.12, -1.6], .015, Y, 0, { seg: 5, id: 57 }); b.tube([q * .135, 1.27, -1.005], [q * .135, 1.12, -.95], .015, Y, 0, { seg: 5, id: 57 }); }
      cockpit(b, { dash: .62, seatZ: -.12, cage: Y, roof: 1.19, back: -.95 });
    },
  };
}

// ---------- car two: front-engined GT coupe ----------
function kite() {
  const H0 = curve([[-2.36, .78], [-2.28, .945], [-2.1, .95], [-1.6, .955], [-1.2, .95], [0, .93], [.75, .925], [1.0, .892], [1.5, .825], [1.9, .75], [2.12, .67], [2.26, .55]]);
  const HF = curve([[-2.36, .78], [-2.28, .935], [-2.1, .955], [-1.7, .985], [-1.29, 1.0], [-.8, .97], [0, .94], [.6, .945], [1.0, .962], [1.36, .945], [1.72, .875], [2.0, .76], [2.24, .58]]);
  const W0 = curve([[-2.36, .80], [-2.2, .87], [-1.7, .915], [-1.29, .935], [-.6, .895], [.2, .89], [.8, .905], [1.36, .92], [1.8, .88], [2.05, .80], [2.26, .64]]);
  const HC = curve([[-2.12, .66], [-2.0, .80], [-1.8, .915], [-1.6, 1.005], [-1.25, 1.135], [-.9, 1.225], [-.5, 1.268], [-.15, 1.268], [.12, 1.235], [.3, 1.178], [.6, 1.04], [.86, .915], [.98, .84], [1.08, .66]]);
  const TP = curve([[-1.8, .80], [-1.0, .94], [-.3, 1], [.4, 1], [.95, .96]]);
  const ax = [{ z: 1.36, y: .335, R: .38, Ro: .565, W: .995 }, { z: -1.29, y: .34, R: .385, Ro: .60, W: 1.045 }];
  const f = (x, y, z) => {
    x = Math.abs(x);
    const bl = smooth(.46, .74, x); let top = lerp(H0(z), HF(z), bl) - .035 * x * x * (1 - bl);
    if (z > .95) top += .022 * (smooth(.20, .25, x) - smooth(.38, .43, x)) * smooth(.95, 1.15, z) * smooth(2.0, 1.6, z);
    const up = Math.max(0, y - .62), dn = Math.max(0, .38 - y); let W = W0(z) - up * up * .55 - dn * dn * .4 - .026 * Math.exp(-(((y - .52) / .13) ** 2)) * smooth(1.0, .5, Math.abs(z));
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); if (r < a.Ro) { const t = smooth(a.Ro, a.R + .01, r); W = Math.max(W, lerp(W, a.W - up * up * .4, t)); } }
    let d = smax(y - top, x - W, .065);
    d = smax(d, z - (2.27 - .24 * x * x - .75 * (y - .40) * (y - .40)), .07); d = smax(d, -2.37 + .09 * x * x + .22 * (y - .66) * (y - .66) - z, .05);
    d = smax(d, (z < -1.6 ? .13 + (-1.6 - z) * .20 : .13) - y, .04);
    const zz = z > 0 ? z + .20 * x * x / .4 : z - .12 * x * x / .4;
    const cab = smax(y - HC(zz) + .055 * x * x / .4, x - (.775 - (y - .93) * .50) * TP(z), .085); d = smin(d, smax(cab, .78 - y, .02), .03);
    for (const a of ax) { const r = Math.hypot(z - a.z, y - a.y); d = Math.max(d, -Math.max(r - a.R, .55 - x)); }
    return d;
  };
  const region = POLY + /* glsl */`
  void carRegion(vec3 p,vec3 n,inout vec3 alb,inout float id,inout int mat,inout float win,inout vec3 glow,inout float lw){
    float ax=abs(p.x); alb=uPaint; ID(1.); mat=1; vec2 s=p.zy; vec3 blk=vec3(.095,.095,.12);
    vec2 cF=s-vec2(1.36,.335), cR=s-vec2(-1.29,.34); float rf=length(cF), rr=length(cR);
    if((rf<.383||rr<.388)&&ax<.94&&(abs(n.x)>.9&&ax<.60||dot(n.zy,rf<rr?cF:cR)<0.)){ alb=vec3(.07,.07,.09); mat=0; ID(30.); return; }
    if(p.y<.145){ alb=blk; mat=0; ID(31.); return; }
    if(p.y>.90){
      vec2 A[6]=vec2[6](vec2(.655,.968),vec2(.245,1.168),vec2(.02,1.200),vec2(-.50,1.203),vec2(-.555,.972),vec2(-.555,.972));
      vec2 B[6]=vec2[6](vec2(-.615,.974),vec2(-.565,1.200),vec2(-.82,1.178),vec2(-1.14,1.060),vec2(-1.27,.995),vec2(-1.20,.978));
      float d=9.; if(ax>.42&&abs(n.x)>.34) d=min(sdP(s,A),sdP(s,B))-.004;
      if(p.z>.14&&n.z>.18) d=min(d,max(max(ax-(.695-(p.y-.95)*.46),.968-p.y),p.y-1.178));
      if(p.z<-.78&&n.y>.2&&abs(n.x)<.6) d=min(d,bx(vec2(p.x*(1.+(p.y-1.1)*.8),p.y),vec2(0.,1.095),vec2(.545,.094),.04));
      if(d<0.){ win=1.; ID(20.); return; } if(d<.021){ alb=blk; mat=0; ID(21.); return; }
      if(n.y>.62&&p.y>1.16&&p.z<.24&&p.z>-1.0){ alb=uTrim; ID(22.); }
    }
    bool fl=(rf<.563&&ax>.66)||(rr<.598&&ax>.68);
    if(fl){ alb=uPaint2; ID(rf<rr?5.:6.); }
    else {
      vec2 D[6]=vec2[6](vec2(.665,.950),vec2(.755,.62),vec2(.735,.245),vec2(-.50,.245),vec2(-.625,.60),vec2(-.58,.955));
      if(ax>.6&&abs(n.x)>.45&&sdP(s,D)<0.) ID(2.);
      if(n.y>.35&&p.z>.985&&p.z<2.03-ax*ax*.32&&ax<.635-(p.z-.985)*.10){ alb=uTrim; ID(3.);
        vec2 h=vec2(ax,p.z); float v1=bx(vec2(h.x-(h.y-1.45)*.22,h.y),vec2(.30,1.52),vec2(.085,.115),.03), v2=bx(h,vec2(0.,1.26),vec2(.15,.045),.02);
        if(v1<0.){ alb=vec3(.045,.045,.06); mat=0; ID(23.+mod(floor(p.z*19.),2.)); } if(v2<0.){ alb=vec3(.045,.045,.06); mat=0; ID(25.);} }
      if(p.y<.600&&p.z>1.62) ID(4.);
      if(p.z<-1.74&&ax<.665&&n.y>.5) ID(7.);
      if(p.y<.625&&p.z<-1.84) ID(10.);
      if(p.y<.23&&abs(p.z)<.72){ alb=blk; ID(11.);} 
      if(ax>.8&&p.z>.80&&p.z<.90&&p.y>.42&&p.y<.80){ alb=blk; mat=0; ID(9.);} }
    if(p.z>1.60&&n.z>.10){
      float g=max(max(ax-(.40+(.54-p.y)*.62),.215-p.y),p.y-.525);
      if(g<0.&&p.z>1.9){ alb=vec3(.05,.05,.07); mat=0; ID(12.); vec2 m=p.xy*rot45; m=abs(fract(m*17.)-.5); alb+=.16*step(.40,max(m.x,m.y)); } else if(g<.018&&p.z>1.9){ alb=blk; mat=0; ID(13.); }
      if(ax>.695&&ax<.80&&p.y>.24&&p.y<.44){ alb=vec3(.05,.05,.07); mat=0; ID(14.); }
      vec2 L[6]=vec2[6](vec2(.475,.630),vec2(.70,.640),vec2(.855,.690),vec2(.872,.775),vec2(.70,.735),vec2(.50,.672)); float d=sdP(vec2(ax,p.y),L);
      if(d<.0){ alb=vec3(.80,.87,.90); mat=0; ID(15.); float r=length(vec2(ax,p.y)-vec2(.725,.690)); if(r<.040) alb=vec3(.12,.14,.18); if(r<.026) alb=vec3(1.); if(d>-.014) alb=vec3(.99,.99,.96); glow+=vec3(1.,.95,.82)*uHead*(r<.030||d>-.014?1.5:.35); } else if(d<.014){ alb=blk; mat=0; ID(16.); }
      if(length(p.xy-vec2(0.,.60))<.034){ alb=vec3(.95,.25,.2); mat=0; ID(17.);} }
    if(p.z<-2.0&&n.z<-.3){
      float a=length(vec2(ax,p.y)-vec2(.655,.790)), b=length(vec2(ax,p.y)-vec2(.405,.780)); float d=min(a-.088,b-.076); float in_=min(a-.040,b-.034);
      if(d<.0){ alb=vec3(.80,.08,.10); mat=0; ID(18.); if(in_<0.) alb=vec3(1.,.62,.58); glow+=vec3(1.,.07,.07)*(uBrake*1.3+uHead*.35)*(in_<0.?1.:.8); } else if(d<.016){ alb=blk; mat=0; ID(19.); }
      if(p.y<.355&&ax<.74){ alb=blk; mat=0; ID(26.); } }
    if(ax>.7&&abs(n.x)>.55&&mat==1){ float u=p.x>0.?-p.z:p.z; vec2 t=(vec2(u,p.y)-vec2(p.x>0.?-.66:-.46,.26))/vec2(1.12,.36); if(all(lessThan(abs(t-.5),vec2(.5)))){ vec4 k=texture(uDecal,vec2(t.x*.5+.5,t.y*.5+.5)); alb=mix(alb,k.rgb,step(.5,k.a)); } }
  }`.replace('rot45', 'mat2(.7071,.7071,-.7071,.7071)');
  return {
    name: 'KITE GT', sub: 'big wing, bigger tire bill', f, region, min: [-1.12, .06, -2.46], max: [1.12, 1.34, 2.34],
    axF: 1.36, axR: -1.29, trF: .845, trR: .88, rF: .335, rR: .34, wF: .27, wR: .33, pipes: [.46, -2.48], headY: .69, headZ: 2.12,
    paints: [{ n: 'Paper white', a: 0xefece4, b: 0xefece4, t: 0x2a2a31 }, { n: 'Harbour teal', a: 0x3f97a0, b: 0x2f7f8a, t: 0x23262c }, { n: 'Racing red', a: 0xd8323a, b: 0xd8323a, t: 0x26242b }, { n: 'Taxi', a: 0xf4b62c, b: 0xf4b62c, t: 0x26262c }, { n: 'Lilac', a: 0xb7a3e0, b: 0xefe9f6, t: 0x2b2836 }],
    wheel: { spokes: 7, style: 'split', col: 0xb98a4a, dish: .06, text: 'MONEY' },
    build(b, g) {
      const K = 0x222228, S = 0xdcdad4, R = 0xe0483e;
      b.push(0, .13, 0, 0, Math.PI / 2); b.extrude([[-.99, 1.80], [-.93, 2.12], [-.60, 2.36], [.60, 2.36], [.93, 2.12], [.99, 1.80]], -.014, .014, K, 0, { id: 41, lw: 2 }); b.pop();
      for (const q of [-1, 1]) {
        b.box(q * .945, .11, .02, .13, .035, 1.72, K, 0, { id: 42, lw: 1 }); b.tube([q * .99, .14, .45], [q * .885, .33, .45], .010, R, 0, { seg: 6, id: 49 }); b.tube([q * .99, .14, -.45], [q * .885, .33, -.45], .010, R, 0, { seg: 6, id: 49 });
        b.push(q * .90, 1.0, .56, q * -.2); b.sphere(0, .03, 0, .105, 0xffffff, MAT.PAINT, { id: 43, lw: 2, seg: 12, s: [1.1, .62, .55] }); b.box(q * -.05, -.05, 0, .10, .03, .04, K, 0, { id: 44 }); b.pop();
        b.box(q * .902, .76, -.40, .022, .028, .17, K, 0, { id: 45, lw: 1 });
        for (const e of [.38, .55]) { b.tube([q * e, .30, -2.22], [q * e, .305, -2.45], .060, S, MAT.METAL, { seg: 16, id: 46, lw: 1 }); b.cyl(q * e, .305, -2.452, .045, .045, .008, 0x0d0d10, 0, { rx: Math.PI / 2, id: 47, lw: .5, seg: 14 }); }
        for (const [z, y, r] of [[1.36, .335, .535], [-1.29, .34, .57]]) for (let i = 0; i < 11; i++) { const a = lerp(-.15, 3.3, i / 10), X = z + Math.cos(a) * r, Yy = y + Math.sin(a) * r; const px = side(f, X, Yy); if (px > .5) b.sphere(q * px, Yy, X, .0125, 0x33343c, 0, { id: 48, lw: 0, seg: 6 }); }
        b.tube([q * .50, .145, 2.24], [q * .46, .36, 2.20], .011, R, 0, { seg: 6, id: 49, lw: .6 });
        b.push(q * .93, .42, 2.02, q * -.35, .28, 0); b.box(0, 0, 0, .15, .012, .20, K, 0, { id: 56, lw: 1, bottom: true }); b.pop();
        b.tube([q * .10 + (q > 0 ? .10 : -.06), .945, .86], [q * .10 + (q > 0 ? .44 : .30), 1.03, .69], .010, K, 0, { seg: 5, id: 50, lw: .4 });
        for (let i = 0; i < 3; i++) b.box(q * (.13 + i * .15), .15, -2.24, .014, .19, .36, K, 0, { id: 58, lw: 1 });
      }
      b.box(0, .44, -2.385, .44, .12, .02, 0xf3efe2, 0, { id: 51, lw: 1 }); b.box(0, .477, -2.398, .31, .046, .006, 0x24242a, 0, { id: 52, lw: 0 });
      // swan-neck wing
      const wy = 1.47, wz = -2.20; b.push(0, wy, wz, Math.PI / 2, 0, -.12); const foil = []; for (let i = 0; i <= 12; i++) { const t = i / 12; foil.push([-.17 + .34 * t, .034 * Math.sin(Math.PI * Math.pow(t, .7)) + .020 * t]); } for (let i = 12; i >= 0; i--) { const t = i / 12; foil.push([-.17 + .34 * t, -.012 * Math.sin(Math.PI * t) + .020 * t - .004]); }
      b.extrude(foil, -.93, .93, K, MAT.PAINT, { id: 53, lw: 2 }); b.pop();
      for (const q of [-1, 1]) { b.push(q * .935, wy, wz, Math.PI / 2); b.extrude([[-.20, -.13], [-.22, .07], [.10, .09], [.24, .05], [.22, -.09]], -.008, .008, 0xffffff, MAT.PAINT, { id: 54, lw: 2 }); b.pop();
        b.push(q * .42, 0, 0, Math.PI / 2); b.extrude([[1.92, .945], [1.98, 1.20], [2.10, 1.50], [2.20, 1.56], [2.28, 1.515], [2.27, 1.485], [2.19, 1.51], [2.13, 1.46], [2.05, 1.18], [2.14, .95]], -.009, .009, K, 0, { id: 55, lw: 1 }); b.pop(); }
      cockpit(b, { dash: .72, seatZ: -.18, cage: R, roof: 1.21, back: -1.15 });
    },
  };
}

// half-width of the body at a given z,y
function side(f, z, y) { let a = .3, c = 1.2; if (f(a, y, z) > 0) return 0; for (let i = 0; i < 22; i++) { const m = (a + c) / 2; f(m, y, z) < 0 ? a = m : c = m; } return a; }

function copyGeo(b, g, off) {
  const inf = g.attributes.info.array, col = g.attributes.color.array, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, base = b.p.length / 3;
  const m = b.m, nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3();
  for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(col[i], col[i + 1], col[i + 2]); b.i.push(inf[i] + off, inf[i + 1], inf[i + 2]); b.u.push(0, 0); }
  for (const i of I) b.x.push(base + i);
}

function cockpit(b, { dash, seatZ, cage, roof, back, seat = 0xb6413b, drop = -.50, rear = false }) {
  const K = 0x1d1c22, L = 0x35333d;
  b.box(0, .15, -.15, 1.30, .05, 2.0, 0x17161b, 0, { id: 70, lw: 0 }); b.box(0, .2, dash + .06, 1.30, .66, .34, K, 0, { id: 71, lw: 1, taper: .03 }); b.box(0, .2, -.02, .20, .22, 1.1, K, 0, { id: 72 });
  b.box(0, .2, back - .05, 1.26, .55, .35, 0x1b1a20, 0, { id: 73, lw: .5 });
  for (const q of [-1, 1]) {
    b.push(q * .34, .20, seatZ); b.box(0, 0, .06, .46, .20, .52, seat, 0, { id: 74 + (q > 0 ? 1 : 0), lw: 1, taper: .02 }); b.push(0, .16, -.20, 0, -.22); b.box(0, 0, 0, .47, .62, .11, seat, 0, { id: 76 + (q > 0 ? 1 : 0), lw: 1, taper: .035 }); b.box(0, .46, .035, .24, .055, .09, 0x201f25, 0, { id: 78, lw: .5 }); b.pop(); b.pop();
  }
  if (rear) { b.box(0, .2, seatZ - .78, 1.16, .30, .46, seat, 0, { id: 81, lw: 1, taper: .02 }); b.push(0, .40, seatZ - 1.02, 0, -.32); b.box(0, 0, 0, 1.16, .52, .12, seat, 0, { id: 82, lw: 1, taper: .03 }); b.pop(); }
  b.push(.34, .74, dash - .22, 0, 1.22); b.geo(new THREE.TorusGeometry(.155, .017, 8, 26), 0x2a2930, 0, 79, 1); b.box(0, -.012, 0, .29, .024, .02, 0x2a2930, 0, { id: 79 }); b.pop();
  person(b, { x: .34, y: drop, z: seatZ - .02, sit: true, pose: 'drive', top: 0x2d6f8f, legs: 0x22242c, hair: 0x1c1719, cap: 0xf0ede4, s: .96 });
  if (!cage) return;
  const t = (a, c) => b.tube(a, c, .021, cage, 0, { seg: 7, id: 80, lw: .8 });
  const zb = seatZ - .32; for (const q of [-1, 1]) { t([q * .56, .2, zb], [q * .46, roof - .08, zb]); t([q * .46, roof - .08, zb], [q * .46, roof - .09, .04]); t([q * .46, roof - .09, .04], [q * .54, .84, dash - .16]); t([q * .46, roof - .08, zb], [q * .50, .45, back + .05]); t([q * .56, .42, zb], [q * .56, .42, dash]); }
  t([-.46, roof - .08, zb], [.46, roof - .08, zb]); t([-.46, roof - .10, zb], [.54, .35, zb]); t([.46, roof - .10, zb], [-.54, .35, zb]); t([-.46, roof - .09, .04], [.46, roof - .09, .04]);
}

function decalTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); g.textBaseline = 'middle';
  const F = (s, w = 900) => `italic ${w} ${s}px "Archivo Variable", "Helvetica Neue", Arial, sans-serif`;
  // boxer: orange sticker (left half)
  g.save(); g.fillStyle = '#ee6a26'; g.transform(1, 0, -.12, 1, 40, 0); g.fillRect(60, 60, 860, 210); g.fillStyle = '#fff8ee'; g.font = F(150); g.fillText('KEEP LEFT', 100, 172, 780); g.restore();
  g.fillStyle = '#25242b'; g.font = F(84, 700); g.fillText('roundabout club', 90, 356, 800);
  // kite: big door script (right half)
  g.fillStyle = '#25242b'; g.font = F(228); g.fillText('TIRE MONEY', 1060, 180, 930); g.font = F(84, 600); g.fillText('sold separately', 1070, 350, 620); g.fillStyle = '#e0483e'; g.fillRect(1700, 318, 270, 62);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
let DECAL = null;
const V = h => new THREE.Vector3((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);

export const SPECS = [boxer(), kite(), sedan({ POLY, side, cockpit })];
const CACHE = new Map();
function wheelSet(s, col = s.wheel.col) { // wheels come in the colour the paint asks for
  const key = s.name + col; if (CACHE.has(key)) return CACHE.get(key); const k = s.rim || .72, lip = col === 0x2b2b32 ? 0x3a3a43 : 0xe3e0da;
  const o = { wf: wheelGeo({ ...s.wheel, col, lip, R: s.rF, w: s.wF, rim: s.rF * k }), wr: wheelGeo({ ...s.wheel, col, lip, R: s.rR, w: s.wR, rim: s.rR * k, dish: s.wheel.dish + .03 }) }; CACHE.set(key, o); return o;
}
export function carGeometry(k, res = Q.car) {
  const key = k + ':' + res; if (CACHE.has(key)) return CACHE.get(key);
  const s = SPECS[k], shell = meshShell(s.f, s.min, s.max, res), b = new Builder(), g = {}; b.lw = 1; s.build(b, g);
  const out = { shell, parts: b.mesh(), ...wheelSet(s), tail: g.tail }; CACHE.set(key, out); return out;
}

const shared = { mat: null };
export class Car {
  constructor(k, obj, { res = Q.car, paint = 0, driver = true } = {}) {
    const s = this.spec = SPECS[k], G = carGeometry(k, res); DECAL = DECAL || decalTexture(); this.kind = k;
    const u = this.u = { uPaint: { value: V(0) }, uPaint2: { value: V(0) }, uTrim: { value: V(0) }, uHead: { value: 0 }, uDecal: { value: DECAL }, uObj: { value: obj }, uBrake: { value: 0 } };
    const mk = o => { const m = toon({ defines: { NOCUT: 1 }, ...o, uniforms: { ...u } }); return m; };
    this.mShell = mk({ carRegion: s.region }); this.mGlass = mk({ carRegion: s.region, glass: true, ...(s.tint ? { defines: { NOCUT: 1, TINT: 1 } } : {}) }); this.mParts = mk({});
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.shell = new THREE.Mesh(G.shell, this.mShell); this.parts = new THREE.Mesh(G.parts, this.mParts); this.body.add(this.shell, this.parts);
    // painted add-ons (tail, mirrors, end plates) are white in the buffer and tinted here
    this.partsWhite = findWhite(G.parts);
    this.glass = new THREE.Mesh(G.shell, this.mGlass); this.glass.matrixAutoUpdate = false; this.glass.frustumCulled = false;
    this.wheels = [];
    for (let i = 0; i < 4; i++) {
      const front = i < 2, q = i % 2 ? 1 : -1, g = front ? G.wf : G.wr, piv = new THREE.Group(), spin = new THREE.Group(), tilt = new THREE.Group();
      piv.position.set(q * (front ? s.trF : s.trR), front ? s.rF : s.rR, front ? s.axF : s.axR); tilt.rotation.z = q > 0 ? -Math.PI / 2 : Math.PI / 2; 
      const a = new THREE.Mesh(g.tyre, this.mParts), b = new THREE.Mesh(g.spokes, this.mParts), c = new THREE.Mesh(g.blur, this.mParts); c.visible = false; spin.add(a, b, c); tilt.add(spin); if (s.caliper) tilt.add(new THREE.Mesh(caliperGeo({ R: front ? s.rF : s.rR, w: front ? s.wF : s.wR, dish: s.wheel.dish + (front ? 0 : .03), col: s.caliper, flip: q > 0 }), this.mParts)); piv.add(tilt); this.root.add(piv);
      this.wheels.push({ piv, spin, tilt, tyre: a, spokes: b, blur: c, q, front, a: 0 });
    }
    this.root.traverse(o => { if (o.isMesh) { o.layers.enable(1); } });
    this.setPaint(paint);
  }
  setPaint(i) {
    const p = this.spec.paints, c = p[(i % p.length + p.length) % p.length]; this.paint = i; this.u.uPaint.value.copy(V(c.a)); this.u.uPaint2.value.copy(V(c.b)); this.u.uTrim.value.copy(V(c.t));
    if (c.w) { const G = wheelSet(this.spec, c.w); this.wheels.forEach(w => { const g = w.front ? G.wf : G.wr; w.tyre.geometry = g.tyre; w.spokes.geometry = g.spokes; w.blur.geometry = g.blur; }); }
    const g = this.parts.geometry; if (!this.ownColor) { this.ownColor = g.attributes.color.clone(); const ng = new THREE.BufferGeometry(); for (const k in g.attributes) ng.setAttribute(k, g.attributes[k]); ng.setAttribute('color', this.ownColor); ng.setIndex(g.index); ng.boundingSphere = g.boundingSphere; this.parts.geometry = ng; }
    const v = V(c.a); for (const k of this.partsWhite) this.ownColor.setXYZ(k, v.x, v.y, v.z); this.ownColor.needsUpdate = true; return c.n;
  }
  addTo(p) { p.scene.add(this.root); p.glass.add(this.glass); }
  removeFrom(p) { p.scene.remove(this.root); p.glass.remove(this.glass); }
  sync() { this.root.updateMatrixWorld(true); this.glass.matrix.copy(this.body.matrixWorld); this.glass.matrixWorld.copy(this.body.matrixWorld); }
}
function findWhite(g) { const m = g.attributes.info.array, c = g.attributes.color.array, o = []; for (let i = 0; i < m.length; i += 3) if (m[i + 1] === MAT.PAINT && c[i] === 1 && c[i + 1] === 1 && c[i + 2] === 1) o.push(i / 3); return o; }
