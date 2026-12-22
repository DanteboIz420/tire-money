import * as THREE from 'three';
import { makeNoise2D, makeNoise3D } from './noise.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Vector3((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);

// One set of uniforms shared by every material, so changing the light changes the whole picture at once.
export const U = {
  uTime: { value: 0 }, uCam: { value: V3(0, 0, 0) }, uRef: { value: 60 },
  uSun: { value: V3(-.75, .62, .35).normalize() }, uSunCol: { value: V3(1, 1, 1) }, uShade: { value: V3(.5, .5, .6) },
  uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uSmokeSh: { value: null },
  uN2: { value: null }, uN3: { value: null },
  uSdf: { value: null }, uSkid: { value: null }, uMap: { value: new THREE.Vector4(-160, -160, 320, 320) },
  uNight: { value: 0 }, uAsph: { value: V3(.5, .5, .5) }, uCloud: { value: .5 },
  uCar: { value: V3(0, 0, 0) }, uCarF: { value: new THREE.Vector2(0, 1) }, uCut: { value: 5.2 }, uBrake: { value: 0 },
  uWaterA: { value: V3(0, 0, 0) }, uWaterB: { value: V3(0, 0, 0) }, uWaterC: { value: V3(0, 0, 0) },
};
export function initNoise() { U.uN2.value = makeNoise2D(); U.uN3.value = makeNoise3D(); }

// Four times of day. "smoke" runs from deepest shadow to brightest highlight.
export const MOODS = {
  golden: {
    label: 'Golden hour', sun: [-.75, .60, .34], sunCol: [1.075, .99, .885], shade: [.415, .455, .645], night: 0, cloud: .55,
    asph: 0x807b85, water: [0x2f6f8c, 0x3f8ba3, 0xf3e6cf], haze: 0xf1c79c, hazeAmt: .55, ray: [1.0, .66, .34], rayAmt: .15,
    smoke: [0x5f78a3, 0x8ea4c4, 0xc9c6d2, 0xf7dfc4, 0xfff6e4], ink: 0x17131f,
  },
  noon: {
    label: 'Flat noon', sun: [-.55, .80, .42], sunCol: [1.03, 1.02, .98], shade: [.50, .53, .66], night: 0, cloud: .35,
    asph: 0x8d8a8c, water: [0x2a7fa6, 0x45a0bd, 0xffffff], haze: 0xcfe3ea, hazeAmt: .35, ray: [1, 1, .9], rayAmt: .05,
    smoke: [0x8b9ab0, 0xb0bccb, 0xd3dae2, 0xeef1f3, 0xffffff], ink: 0x14141a,
  },
  dusk: {
    label: 'Pink dusk', sun: [-.80, .46, .22], sunCol: [1.13, .84, .83], shade: [.35, .335, .60], night: .55, cloud: .5,
    asph: 0x7c6c84, water: [0x3a3f7d, 0x6a57a0, 0xffb9b0], haze: 0xf08aa0, hazeAmt: .6, ray: [1, .42, .5], rayAmt: .22,
    smoke: [0x4e4a8a, 0x8170b0, 0xc894bd, 0xffbfb4, 0xffe9d4], ink: 0x140f22,
  },
  night: {
    label: 'Midnight', sun: [-.55, .78, -.20], sunCol: [.52, .60, .86], shade: [.215, .235, .43], night: 1, cloud: .4,
    asph: 0x77788c, water: [0x14244a, 0x21407a, 0x8fb6ff], haze: 0x2b3a74, hazeAmt: .6, ray: [.3, .42, .9], rayAmt: .10,
    smoke: [0x2b3560, 0x46548a, 0x6f80b4, 0xa3b2dc, 0xdbe6ff], ink: 0x080912,
  },
};
export const look = { smoke: [0, 1, 2, 3, 4].map(() => V3()), accent: [0, 1, 2, 3, 4].map(() => V3()), ink: V3(), haze: V3(), hazeAmt: { value: 0 }, ray: V3(), rayAmt: { value: 0 } };

function mixV(v, a, k) { v.x += (a[0] - v.x) * k; v.y += (a[1] - v.y) * k; v.z += (a[2] - v.z) * k; }
const arr = h => { const c = C(h); return [c.x, c.y, c.z]; };
export function applyMood(name, k = 1) {
  const m = MOODS[name];
  const L = Math.hypot(...m.sun); mixV(U.uSun.value, m.sun.map(v => v / L), k); U.uSun.value.normalize();
  mixV(U.uSunCol.value, m.sunCol, k); mixV(U.uShade.value, m.shade, k); mixV(U.uAsph.value, arr(m.asph), k);
  mixV(U.uWaterA.value, arr(m.water[0]), k); mixV(U.uWaterB.value, arr(m.water[1]), k); mixV(U.uWaterC.value, arr(m.water[2]), k);
  U.uNight.value += (m.night - U.uNight.value) * k; U.uCloud.value += (m.cloud - U.uCloud.value) * k;
  m.smoke.forEach((c, i) => mixV(look.smoke[i], arr(c), k));
  mixV(look.ink, arr(m.ink), k); mixV(look.haze, arr(m.haze), k); mixV(look.ray, m.ray, k);
  look.hazeAmt.value += (m.hazeAmt - look.hazeAmt.value) * k; look.rayAmt.value += (m.rayAmt - look.rayAmt.value) * k;
}
