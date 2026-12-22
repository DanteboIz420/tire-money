import * as THREE from 'three';
import { U } from './globals.js';
import { clamp, TAU } from '../util.js';
import { Q } from './quality.js';

// Tyre smoke. Every puff is drawn as a lumpy 3D ball (noise-displaced sphere impostor). Balls are blended with a
// "highest one wins, softly" weight, so hundreds of them melt into one cloud with a single smooth surface.
// The pipeline then shades that surface in five flat tones. A second pass from the sun gives real smoke shadows.
const MAX = 1500;
const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };

export class Smoke {
  constructor(pipe) {
    this.p = new Float32Array(MAX * 3); this.v = new Float32Array(MAX * 3); this.s = new Float32Array(MAX * 8); this.n = 0; this.head = 0; // s: size0,size1,age,life,seed,rot,op,tint
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...add, uniforms: { uN3: U.uN3, uCam: U.uCam, uRef: U.uRef, tG: { value: pipe.rtScene.textures[1] }, uTime: U.uTime }, vertexShader: `
      in vec4 iA,iB; in float iC; out vec2 vQ; out vec3 vR,vUp,vF; flat out vec4 a,b; flat out float c; out vec4 vP;
      void main(){ a=iA; b=iB; c=iC; vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vF=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        vQ=position.xy*1.42; vec3 w=iA.xyz+(vR*vQ.x+vUp*vQ.y)*iA.w; gl_Position=vP=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `precision highp float; precision highp sampler3D;
      in vec2 vQ; in vec3 vR,vUp,vF; flat in vec4 a,b; flat in float c; in vec4 vP; uniform sampler3D uN3; uniform sampler2D tG; uniform vec3 uCam; uniform float uRef,uTime;
      layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      void main(){ float age=b.x, d=length(vQ); if(d>1.42) discard;
        float cs=cos(b.z),sn=sin(b.z); vec2 q=mat2(cs,-sn,sn,cs)*vQ; float z0=sqrt(max(0.,1.45-d*d));
        vec3 sp=vec3(q,z0)*mix(.36,.27,age)+vec3(b.y*7.3,b.y*3.1-age*.16,b.y*5.7); vec4 n=texture(uN3,sp); float f=texture(uN3,sp*2.35+.31).a;
        float lump=n.a*.72+f*.28; float rr=d-(lump-.46)*mix(.62,.95,age);
        float m=smoothstep(1.,.74,rr); float er=smoothstep(.38,1.,age); m*=smoothstep(er*.78-.16,er*.78+.10,lump); if(m<.004) discard; // old smoke tears into wisps
        float z=sqrt(max(0.,1.-min(rr*rr,1.))); vec3 gr=(n.rgb-.5)*2.; gr.xy=transpose(mat2(cs,-sn,sn,cs))*gr.xy;
        vec3 nn=normalize(vec3(vQ,z*.95+.12)-gr*.62); vec3 N=vR*nn.x+vUp*nn.y+vF*nn.z;
        vec3 P=a.xyz+(vR*vQ.x+vUp*vQ.y+vF*z)*a.w; vec3 rv=P-uCam; float t=length(rv); rv/=t; float h=clamp(uCam.y/max(-rv.y,.05)-t,0.,7.5);
        float sd=texture(tG,vP.xy/vP.w*.5+.5).a+uRef; m*=clamp((sd-t)*2.2+.55,0.,1.); if(m<.004) discard;
        float W=m*exp2(h*3.1-11.); o0=vec4(N*W,W); o1=vec4(W,h*W,m*b.w,c*W); }` });
    this.matL = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...add, uniforms: {}, vertexShader: `in vec4 iA,iB; out vec2 q; out float z; flat out float k; void main(){ vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); q=position.xy; vec4 p=projectionMatrix*viewMatrix*vec4(iA.xyz+(r*q.x+u*q.y)*iA.w*1.12,1.); z=p.z*.5+.5; k=iB.w*(1.-smoothstep(.45,1.,iB.x)*.9); gl_Position=p; }`,
      fragmentShader: `precision highp float; in vec2 q; in float z; flat in float k; layout(location=0) out vec4 o; void main(){ float d=dot(q,q); if(d>1.) discard; float w=(1.-d)*(1.-d)*1.5*k; o=vec4(w,w*z,0.,0.); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); pipe.smoke = this; this.wind = [.55, -.42];
  }
  emit(x, y, z, vx, vy, vz, s0, s1, life, op = 1, tint = 0) {
    const i = this.head; this.head = (this.head + 1) % MAX; this.n = Math.min(MAX, this.n + 1); const p = i * 3, q = i * 8; this.p[p] = x; this.p[p + 1] = y; this.p[p + 2] = z; this.v[p] = vx; this.v[p + 1] = vy; this.v[p + 2] = vz;
    const s = this.s; s[q] = s0; s[q + 1] = s1 * Q.puffSize; s[q + 2] = 0; s[q + 3] = life; s[q + 4] = Math.random(); s[q + 5] = Math.random() * TAU; s[q + 6] = op; s[q + 7] = tint;
  }
  update(dt, car, time) {
    const { p, v, s } = this, A = this.A.array, B = this.B.array, C = this.C.array; let k = 0; const cx = car ? car.x : 0, cz = car ? car.z : 0, cvx = car ? car.vx : 0, cvz = car ? car.vz : 0, cs = Math.hypot(cvx, cvz); const dr = Math.exp(-dt * 2.3), dy = Math.exp(-dt * 1.5);
    for (let i = 0; i < this.n; i++) {
      const a = i * 3, q = i * 8; const life = s[q + 3]; if (s[q + 2] >= life) continue; s[q + 2] += dt; const t = s[q + 2] / life; if (t >= 1) { s[q + 2] = life; continue; }
      let x = p[a], y = p[a + 1], z = p[a + 2]; const sz = s[q] + (s[q + 1] - s[q]) * (1 - Math.pow(1 - t, 2.6));
      // slow swirl: divergence-free, so the cloud curls instead of spreading evenly
      const f = .21, w = time * .35, ux = Math.sin(z * f + w) * Math.cos(y * .5 + w * .7) + Math.sin(z * .53 - w * 1.3) * .5, uz = -Math.sin(x * f - w * .8) * Math.cos(y * .4 - w) - Math.sin(x * .47 + w) * .5;
      const G = 1.5 * t + .25; v[a] = v[a] * dr + (ux * G + this.wind[0] * 1.4) * dt * 1.5; v[a + 2] = v[a + 2] * dr + (uz * G + this.wind[1] * 1.4) * dt * 1.5; v[a + 1] = v[a + 1] * dy + (.62 - y * .12) * dt * 1.2;
      if (cs > 3) { const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz; if (d2 < 14 && y < 2.4) { const e = (1 - d2 / 14) * dt * 3.2; v[a] += (cvx * .5 + dx * 1.8 - dz * .9) * e; v[a + 2] += (cvz * .5 + dz * 1.8 + dx * .9) * e; v[a + 1] += e * 1.6; } }
      x += v[a] * dt; y += v[a + 1] * dt; z += v[a + 2] * dt; if (y < sz * .42) y += (sz * .42 - y) * Math.min(1, dt * 6); p[a] = x; p[a + 1] = y; p[a + 2] = z;
      const o = k * 4; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = sz; B[o] = t; B[o + 1] = s[q + 4]; B[o + 2] = s[q + 5] + t * (s[q + 4] - .5) * 2.4; B[o + 3] = s[q + 6] * clamp(t * 22) * (1 - Math.pow(t, 3)); C[k] = s[q + 7]; k++;
    }
    this.g.instanceCount = k; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; for (const b of [this.A, this.B, this.C]) { b.clearUpdateRanges(); b.addUpdateRange(0, Math.max(1, k) * b.itemSize); }
  }
  renderLight(r, P) { r.setRenderTarget(P.rtSmokeSh); r.setClearColor(0, 0); r.clear(true, false, false); if (!this.g.instanceCount) return; this.mesh.material = this.matL; const m = P.sunCam.layers.mask; P.sunCam.layers.set(0); r.render(this.scene, P.sunCam); P.sunCam.layers.mask = m; }
  renderView(r, P, cam) { r.setRenderTarget(P.rtSmoke); r.setClearColor(0, 0); r.clear(true, false, false); if (!this.g.instanceCount) return; this.mesh.material = this.mat; r.render(this.scene, cam); }
}
