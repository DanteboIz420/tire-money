import * as THREE from 'three';
import { U } from './globals.js';
import { Builder } from './builder.js';
import { toon, COMMON } from './toon.js';
import { TAU, clamp, rng } from '../util.js';

const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide };
// Wind-blown torch flame: white core, amber body, magenta tail.
export function flame(pos, size = 1) {
  const n = 40, P = [], I = []; for (let i = 0; i <= n; i++) { P.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...over, uniforms: { uTime: U.uTime, uN2: U.uN2, uCam: U.uCam, uCar: U.uCar, uPos: { value: pos }, uS: { value: size } }, vertexShader: `uniform float uTime,uS; uniform vec3 uCam,uPos; out vec2 v; out vec3 vW;
    vec3 c(float t){ float a=uTime*4.2-t*7., b=uTime*2.3-t*4.; vec3 w=vec3(.92,.26,-.62); return uPos+uS*(w*(t*t*7.2+t*1.6)+vec3(0.,1.,0.)*(sin(min(t*2.6,1.57))*2.0+t*1.4)+vec3(sin(a)*.3,sin(b)*.55,cos(a*.8)*.45)*t*1.5); }
    void main(){ float t=position.x; vec3 p=c(t), d=normalize(c(t+.02)-p), s=normalize(cross(d,normalize(uCam-p))); float w=uS*1.75*(pow(1.-t,.8)*smoothstep(-.06,.16,t)+.10*(1.-t)); v=vec2(t,position.y); vW=p+s*position.y*w; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `precision highp float; uniform sampler2D uN2; uniform float uTime; uniform vec3 uCam,uCar; in vec2 v; in vec3 vW; layout(location=0) out vec4 o; layout(location=1) out vec4 g; void main(){ float t=v.x; float n=texture(uN2,vec2(t*.42-uTime*.42,v.y*.11+uTime*.05)).a, n2=texture(uN2,vec2(t*1.1-uTime*.8,v.y*.3)).r;
      vec3 d=normalize(uCar+vec3(0.,.6,0.)-uCam), r=vW-uCam; if(length(r-d*dot(r,d))<4.6+(n-.5)*2.) discard; // never hide the car
      float y=abs(v.y), e=y*1.02+(n-.5)*(.7+t*1.7)*(1.-y*y)+(n2-.5)*.42*(1.-y*y)+smoothstep(.72,1.,y)*.6; e+=smoothstep(.45,1.,t)*(n2-.18)*2.0+smoothstep(.86,1.,t); if(e>.80) discard; float k=e+t*1.05;
      vec3 c=vec3(1.16,1.10,.86); c=mix(c,vec3(1.12,.84,.34),step(.20,k)); c=mix(c,vec3(1.08,.55,.17),step(.50,k)); c=mix(c,vec3(.98,.30,.17),step(.82,k)); c=mix(c,vec3(.80,.17,.34),step(1.12,k)); c=mix(c,vec3(.52,.14,.44),step(1.40,k)); o=vec4(c,.98); g=vec4(0.); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}

// Little flat flecks: sparks, rubber crumbs, petals, exhaust pops, wind streaks.
export class Flecks {
  constructor(pipe, N = 700) {
    this.N = N; this.d = new Float32Array(N * 12); this.h = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.instanceCount = 0; this.g = g;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...over, uniforms: { uCam: U.uCam }, vertexShader: `in vec4 iA,iB,iC; uniform vec3 uCam; out vec2 v; flat out vec4 c; void main(){ v=position.xy*2.; c=iC; vec3 p=iA.xyz, w=normalize(uCam-p), d=iB.xyz; float l=length(d); d=l>.001?d/l:vec3(1.,0.,0.); vec3 s=normalize(cross(d,w)); vec3 q=p+d*position.x*max(iB.w,iA.w)+s*position.y*iA.w; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`, fragmentShader: `precision highp float; in vec2 v; flat in vec4 c; layout(location=0) out vec4 o; layout(location=1) out vec4 g; void main(){ if(abs(v.y)>1.-v.x*v.x) discard; o=vec4(c.rgb,c.a); g=vec4(0.); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; pipe.glass.add(o);
  }
  // kind 0 spark (falls, stretches) · 1 petal (flutters) · 2 crumb
  add(x, y, z, vx, vy, vz, size, life, col, kind = 0) { this.d.set([x, y, z, vx, vy, vz, size, life, life, col, kind, Math.random() * TAU], this.h * 12); this.h = (this.h + 1) % this.N; }
  update(dt, t, car) {
    const d = this.d, a = this.a.array, b = this.b.array, c = this.c.array; let k = 0;
    for (let i = 0; i < this.N; i++) { const q = i * 12; if (d[q + 7] <= 0) continue; d[q + 7] -= dt; const kind = d[q + 10], ph = d[q + 11], u = d[q + 7] / d[q + 8]; if (kind === 1) { const e = Math.exp(-dt * 1.6); d[q + 3] = d[q + 3] * e + (.7 + Math.sin(t * 2.1 + ph) * 1.0) * dt * 1.5; d[q + 5] = d[q + 5] * e + (-.5 + Math.cos(t * 1.7 + ph) * 1.0) * dt * 1.5; d[q + 4] = d[q + 4] * e - 1.5 * dt; if (car) { const dx = d[q] - car.x, dz = d[q + 2] - car.z, r = dx * dx + dz * dz; if (r < 12 && d[q + 1] < 2.5) { d[q + 3] += (dx * 3 + car.vx * .5) * dt * 3; d[q + 5] += (dz * 3 + car.vz * .5) * dt * 3; d[q + 4] += 9 * dt; } } } else d[q + 4] -= 9.8 * dt;
      d[q] += d[q + 3] * dt; d[q + 1] += d[q + 4] * dt; d[q + 2] += d[q + 5] * dt; if (d[q + 1] < .04) { d[q + 1] = .04; d[q + 4] *= -.35; d[q + 3] *= .6; d[q + 5] *= .6; }
      const o = k * 4; a[o] = d[q]; a[o + 1] = d[q + 1]; a[o + 2] = d[q + 2]; a[o + 3] = d[q + 6] * (kind === 0 ? u : 1); if (kind === 0) { b[o] = d[q + 3]; b[o + 1] = d[q + 4]; b[o + 2] = d[q + 5]; b[o + 3] = Math.hypot(d[q + 3], d[q + 4], d[q + 5]) * .045 + .05; } else { const s = t * 3 + ph; b[o] = Math.cos(s); b[o + 1] = Math.sin(s * 1.3) * .8; b[o + 2] = Math.sin(s); b[o + 3] = d[q + 6] * 1.5; }
      const h = d[q + 9], g = kind === 0 ? 1.5 : 1; c[o] = (h >> 16 & 255) / 255 * g; c[o + 1] = (h >> 8 & 255) / 255 * g; c[o + 2] = (h & 255) / 255 * g; c[o + 3] = kind === 0 ? 1 : clamp(u * 5); k++; }
    this.g.instanceCount = k; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}

// Cones that can be knocked about, plus gulls overhead.
export class Cones {
  constructor(pipe, world) {
    const b = new Builder(); b.box(0, 0, 0, .46, .05, .46, 0x2b2c36, 0, { id: 200, lw: 2 }); b.lathe([[.185, .05], [.135, .28], [.135, .28], [.10, .45], [.10, .45], [.035, .74], [0, .745]], [[.95, .42, .14], [.95, .42, .14], [.97, .95, .9], [.97, .95, .9], [.95, .42, .14], [.95, .42, .14]], 0, { seg: 14, id: 201, lw: 2 });
    this.g = b.mesh(); this.list = []; const Y = [-106, 24], put = (x, z) => this.list.push({ x, z, y: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, home: [x, z], t: 0 }); 
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; put(Y[0] - 2 + Math.cos(a) * 4.2, Y[1] + 6 + Math.sin(a) * 4.2); } for (let i = 0; i < 9; i++) put(Y[0] - 24 + i * 5.2, Y[1] - 26); for (let i = 0; i < 5; i++) { put(-14 + i * 1.5, 104.6); put(83 + i * 1.3, -78.5 + i * 1.3); put(-8.5, -34 - i * 1.4); }
    this.m = new THREE.InstancedMesh(this.g, toon({ defines: { NOCUT: 1 } }), this.list.length); this.m.frustumCulled = false; this.m.layers.enable(1); pipe.scene.add(this.m); this.w = world; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.dirty = true;
  }
  reset() { for (const c of this.list) { c.x = c.home[0]; c.z = c.home[1]; c.y = c.vx = c.vy = c.vz = c.rx = c.rz = c.wx = c.wz = 0; } this.dirty = true; }
  update(dt, p) {
    let hits = 0; const s = Math.sin(p.yaw), k = Math.cos(p.yaw); this.list.forEach(c => { const dx = c.x - p.x, dz = c.z - p.z, f = dx * s + dz * k, l = dx * k - dz * s; c.t -= dt; if (c.y < 1.1 && Math.abs(f) < 2.5 && Math.abs(l) < 1.2 && p.speed > .8) { if (c.t <= 0) { hits++; } c.t = .5; const q = Math.sign(l) || 1; const kx = p.vx - p.r * dz * -1, kz = p.vz - p.r * dx; c.vx = kx * .95 + k * q * 2.4; c.vz = kz * .95 - s * q * 2.4; c.vy = 2 + p.speed * .16 + Math.random() * 1.5; c.wx = (Math.random() - .5) * 16 + 6; c.wz = (Math.random() - .5) * 16; this.dirty = true; }
      const mv = Math.abs(c.vx) + Math.abs(c.vz) + Math.abs(c.vy) + c.y; if (mv > .02) { this.dirty = true; c.vy -= 14 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.wx * dt; c.rz += c.wz * dt; if (this.w.F.l(c.x, c.z) > -1.2) { c.vx *= -.4; c.vz *= -.4; const g = this.w.F.grad(this.w.F.land, c.x, c.z); c.x -= g[0] * .3; c.z -= g[1] * .3; } if (c.y < 0) { c.y = 0; c.vy = c.vy < -2 ? -c.vy * .4 : 0; const e = Math.exp(-dt * 5); c.vx *= e; c.vz *= e; c.wx *= e; c.wz *= e; if (Math.abs(c.vx) + Math.abs(c.vz) < .4) { c.vx = c.vz = c.wx = c.wz = 0; const up = Math.cos(c.rx) * Math.cos(c.rz) > .75; c.rx = up ? 0 : Math.PI / 2 * .86; c.rz = up ? 0 : c.rz; } } } });
    if (this.dirty) { this.dirty = false; this.list.forEach((c, i) => { const o = this.o, tip = Math.abs(Math.sin(c.rx)) * .2 + Math.abs(Math.sin(c.rz)) * .1; o.position.set(c.x, c.y + this.w.height(c.x, c.z) + tip, c.z); o.rotation.set(c.rx, 0, c.rz); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); }); this.m.instanceMatrix.needsUpdate = true; } return hits;
  }
}
export class Gulls {
  constructor(pipe) {
    const m = toon({ defines: { NOCUT: 1 }, side: THREE.DoubleSide }), body = new Builder(), wing = new Builder(); body.sphere(0, 0, 0, .16, 0xf7f3ea, 0, { s: [.8, .7, 2.4], id: 210, lw: 1 }); body.box(0, .0, .38, .06, .05, .14, 0xf0a030, 0, { id: 211 }); wing.raw([0, 0, .17, .62, .05, .12, .62, .05, -.12, 0, 0, -.16, 1.25, 0, -.12], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], null, [0, 1, 2, 0, 2, 3, 1, 4, 2], 0xe9e6e0, 0, 212, 1); const bg = body.mesh(), wg = wing.mesh(); const R = rng(8); this.b = [];
    for (let i = 0; i < 11; i++) { const o = new THREE.Group(), l = new THREE.Mesh(wg, m), r = new THREE.Mesh(wg, m), c = new THREE.Mesh(bg, m); r.scale.x = -1; o.add(c, l, r); o.traverse(q => q.layers.enable(1)); o.scale.setScalar(1.25); pipe.scene.add(o); this.b.push({ o, l, r, a: R() * TAU, R: 16 + R() * 34, h: 9 + R() * 7, s: .12 + R() * .1, cx: [0, 58, -80, 112][i % 4], cz: [10, 96, 70, -10][i % 4], p: R() * TAU }); }
  }
  update(dt, t) { for (const b of this.b) { b.a += b.s * dt; const x = b.cx + Math.cos(b.a) * b.R, z = b.cz + Math.sin(b.a) * b.R * .8; b.o.position.set(x, b.h + Math.sin(t * .5 + b.p) * 1.2, z); b.o.rotation.set(0, -b.a, .28, 'YXZ'); const g = Math.sin(t * .4 + b.p) > .1 ? .12 : 1, f = Math.sin(t * 9 + b.p) * .55 * g + .1; b.l.rotation.z = f; b.r.rotation.z = -f; } }
}
