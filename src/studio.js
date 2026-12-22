// Developer view: ?studio=0 or ?studio=1 puts one car on a bare floor. Angles come from the URL.
import * as THREE from 'three';
import { Pipeline } from './gfx/pipeline.js';
import { U, initNoise, applyMood } from './gfx/globals.js';
import { groundMat } from './gfx/toon.js';
import { Car } from './car/cars.js';
import { Builder } from './gfx/builder.js';

export function studio(q) {
  THREE.ColorManagement.enabled = false;
  const r = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: false, preserveDrawingBuffer: true }); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  initNoise(); applyMood(q.get('mood') || 'golden');
  const sdf = new THREE.DataTexture(new Float32Array([-20, 20, 60, 0]), 1, 1, THREE.RGBAFormat, THREE.FloatType); sdf.needsUpdate = true; U.uSdf.value = sdf;
  const sk = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); sk.needsUpdate = true; U.uSkid.value = sk;
  const p = new Pipeline(r); const b = new Builder(); b.box(0, -.2, 0, 60, .2, 60, 0xffffff); const m = new THREE.Mesh(b.mesh(), groundMat()); p.scene.add(m);
  const t0 = performance.now(); const car = new Car(+q.get('studio'), 0, { paint: +(q.get('paint') || 0) }); console.log('car ms', performance.now() - t0, car.shell.geometry.index.count / 3); car.addTo(p); car.sync();
  car.wheels.forEach(w => { if (w.front) w.piv.rotation.y = +(q.get('steer') || 0); });
  const cam = new THREE.PerspectiveCamera(24, 1, 1, 200);
  window.view = (yaw, pitch, dist, ty = .55, mood) => {
    const w = innerWidth * devicePixelRatio, h = innerHeight * devicePixelRatio; r.setPixelRatio(1); r.setSize(w, h, false); p.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (mood) applyMood(mood); car.u.uHead.value = U.uNight.value;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + ty, Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(0, ty, 0); cam.updateMatrixWorld(); U.uRef.value = dist * 1.8; car.sync();
    U.uCar.value.set(0, 0, 0); p.render(cam, new THREE.Vector3());
  };
  view(+(q.get('yaw') || .7), +(q.get('pitch') || .6), +(q.get('dist') || 14));
  window.P = p; window.CAR = car;
}
