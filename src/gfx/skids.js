import * as THREE from 'three';
import { U } from './globals.js';
import { MAP } from '../world/layout.js';
import { Q } from './quality.js';

// Tyre marks are painted into one big map that is never cleared, so the island keeps a record of every slide.
export class Skids {
  constructor(r) {
    const S = Math.min(Q.skid, r.capabilities.maxTextureSize); this.rt = new THREE.WebGLRenderTarget(S, S, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); U.uSkid.value = this.rt.texture;
    const N = this.N = 64; this.pos = new Float32Array(N * 4 * 3); this.at = new Float32Array(N * 4 * 2); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', this.pa = new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('a', this.aa = new THREE.BufferAttribute(this.at, 2)); const I = []; for (let i = 0; i < N; i++) { const k = i * 4; I.push(k, k + 1, k + 3, k, k + 3, k + 2); } g.setIndex(I);
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uMap: U.uMap }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'in vec2 a; out vec2 v; uniform vec4 uMap; void main(){ v=a; vec2 u=(position.xz-uMap.xy)/uMap.zw; gl_Position=vec4(u*2.-1.,0.,1.); }',
      fragmentShader: 'precision highp float; in vec2 v; layout(location=0) out vec4 o; void main(){ float e=1.-smoothstep(.55,1.,abs(v.x)); float g=.82+.18*cos(v.x*9.4); o=vec4(v.y*e*g); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera(); this.n = 0; this.last = []; this.r = r; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(true, false, false); r.setRenderTarget(null);
  }
  add(i, x, z, dx, dz, w, k) { // wheel i now at x,z, rolling direction dx,dz, half width w, darkness k
    const px = dz * w, pz = -dx * w, L = this.last[i], q = { ax: x - px, az: z - pz, bx: x + px, bz: z + pz, k }; if (L && this.n < this.N && (k > .02 || L.k > .02)) { const d = Math.hypot((L.ax + L.bx) / 2 - x, (L.az + L.bz) / 2 - z); if (d < 4 && d > .02) { const o = this.n * 12, a = this.n * 8; this.pos.set([L.ax, 0, L.az, L.bx, 0, L.bz, q.ax, 0, q.az, q.bx, 0, q.bz], o); this.at.set([-1, L.k, 1, L.k, -1, k, 1, k], a); this.n++; } else if (d <= .02) return; } this.last[i] = q;
  }
  flush() { if (!this.n) return; this.g.setDrawRange(0, this.n * 6); this.pa.needsUpdate = this.aa.needsUpdate = true; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.n = 0; }
  clear() { this.last = []; this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(true, false, false); this.r.setRenderTarget(null); }
}
