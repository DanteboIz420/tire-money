// How heavy the picture is allowed to be. Level 0 is a computer, 1 a phone or tablet, 2 a device that already ran out of memory once.
// ?lite=0, 1 or 2 in the address forces a level.
const q = new URLSearchParams(location.search);
const note = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* storage blocked */ } return null; };
export const TOUCH = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
const fell = note('tm-lost') === '1' || (TOUCH && note('tm-boot') === '1');
export const LEVEL = q.has('lite') ? Math.max(0, Math.min(2, +q.get('lite') || 0)) : Math.min(2, (TOUCH ? 1 : 0) + (fell ? 1 : 0));
export const Q = [
  { shadow: 4096, skid: 8192, px: 3.9e6, car: .024, parked: .05, puffs: 1, puffSize: 1, seg: 1, smokeDiv: 2 },
  { shadow: 2048, skid: 4096, px: 1.35e6, car: .034, parked: .07, puffs: .9, puffSize: 1.1, seg: .62, smokeDiv: 2.5 },
  { shadow: 1024, skid: 2048, px: .75e6, car: .046, parked: .09, puffs: .62, puffSize: 1.22, seg: .55, smokeDiv: 3 },
][LEVEL];
// If the phone kills the page while it loads, the next try starts one level lighter.
export const booting = () => { note('tm-boot', '1'); addEventListener('pagehide', () => note('tm-boot', null)); };
export const booted = () => { note('tm-boot', null); };
export const lost = () => { note('tm-lost', '1'); };
