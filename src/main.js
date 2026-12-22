import { studio } from './studio.js';
import { boot } from './game/game.js';
import { booting, booted } from './gfx/quality.js';
const q = new URLSearchParams(location.search);
const ui = document.getElementById('ui');
function start() { try { if (q.has('studio')) { ui.innerHTML = ''; studio(q); } else { booting(); boot(q); } } catch (e) { // no WebGL 2, or a graphics chip that cannot take it: say so instead of showing nothing
  console.error(e); booted(); ui.innerHTML = '<main class="nope"><p class="b them">you up?</p><p class="b them">this one needs a newer phone, or a computer with proper graphics</p><p class="b me">brb</p></main>';
} }
setTimeout(start, 60); // let the loading screen paint first, building the island takes a moment
