// Draws the island as a small text map, to check the road network without opening the game.
import { Field, MAP } from '../src/world/layout.js';
const t = performance.now(), F = new Field(); console.log('field ms', (performance.now() - t) | 0); const t2 = performance.now(); const L = F.trace((r, l) => l), B = F.trace((r, l) => Math.max(-r, l)); console.log('trace ms', (performance.now() - t2) | 0, 'shore', L.map(l => [l.p.length, l.area | 0]).join(' | '), 'blocks', B.map(l => [l.p.length, l.area | 0]).join(' | '));
for (let z = MAP.z + 2; z < MAP.z + MAP.s; z += 7) { let s = ''; for (let x = MAP.x + 2; x < MAP.x + MAP.s; x += 3.6) { const r = F.r(x, z), l = F.l(x, z); s += l > 0 ? '~' : r < 0 ? '#' : r < 4 ? '.' : ' '; } console.log(s, z | 0); }
