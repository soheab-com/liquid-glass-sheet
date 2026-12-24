// The first page. Everything on it is in the sheet, so finding your way is trying it out.
import { mountLiquidGlassSheet } from '../src/index.ts';
import { credit, el, look, lookControls, optionsOf, REPO } from './common.js';

const INSTALL = 'npm install github:soheab-com/liquid-glass-sheet';
const touch = matchMedia('(pointer: coarse)').matches;
const home = el(`<div class="home">
  <div class="first"><p class="pull" style="color:inherit">Pull me up</p>
    <nav class="ways" aria-label="Pages"><a href="demo/">Demo</a><a href="docs/">Docs</a><a href="builder/">Builder</a></nav></div>
  <section><h2>Put it somewhere else</h2><div class="seg places" role="group" aria-label="Place"></div><p style="margin-top:10px">Or drag it there by its grabber, sideways.</p></section>
  <section><h2>Change this sheet</h2><div data-look></div></section>
  <section><h2>Feel it</h2><ul>
    <li><b>Let go anywhere</b>It stays where you leave it, and a flick takes it all the way.</li>
    <li><b>Catch it halfway</b>Every movement is a spring, so you can grab it while it moves.</li>
    <li><b>Pull it too far</b>It gives a little at the top, like a rubber band.</li>
    <li><b>Swipe fast</b>Up opens it all the way, and down brings it back.</li>
    <li><b>Watch the page</b>It goes back into the distance as the sheet comes up.</li>
  </ul></section>
  <section><h2>Use it</h2><p>Plain TypeScript and CSS without dependencies, with components for React and Vue and a custom element.</p>
    <div class="install" style="margin-top:12px"><code>${INSTALL}</code><button type="button">Copy</button></div></section>
  <p class="fine"><a href="${REPO}">GitHub</a>. MPL-2.0. Not affiliated with Apple. <span></span></p>
</div>`);
home.querySelector('.fine span').textContent = credit;
const copy = home.querySelector('.install button');
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(INSTALL);
    copy.textContent = 'Copied';
  } catch {
    copy.textContent = 'Select it';
  }
  setTimeout(() => {
    copy.textContent = 'Copy';
  }, 1600);
};

const words = document.querySelector('.words');
let sheet = null;
const places = home.querySelector('.places');
for (const [id, name] of [
  ['bottom', 'Bottom'],
  ['left', 'Left'],
  ['center', 'Middle'],
  ['right', 'Right'],
]) {
  const button = el(`<button type="button" data-place="${id}">${name}</button>`);
  button.onclick = () => sheet.moveTo(id);
  places.append(button);
}
const pull = home.querySelector('.pull');
function mark() {
  pull.textContent = sheet.placement === 'bottom' ? (touch ? 'Pull me up' : 'Drag me up') : 'Take me to the other side';
  for (const button of places.children) button.setAttribute('aria-pressed', button.dataset.place === sheet.placement);
}
sheet = mountLiquidGlassSheet({
  label: 'Liquid Glass Sheet',
  content: home,
  // Low enough to show the photo, high enough for the way on.
  detents: [() => home.querySelector('.first').offsetHeight + 48, 'medium', 'large'],
  modal: false,
  dismissible: false,
  wide: { from: false },
  movable: true,
  ...optionsOf(look),
  onPlacement: () => mark(),
  onPaint: ({ height }) => {
    if (sheet && sheet.placement !== 'bottom') {
      words.style.opacity = innerWidth < 900 ? 0 : 1;
      return;
    }
    // The words make room before the sheet gets to them.
    const room = innerHeight - height - words.offsetHeight;
    words.style.opacity = Math.max(0, Math.min(1, (room + 40) / 90));
  },
});
mark();
home.querySelector('[data-look]').append(lookControls(() => sheet.setOptions(optionsOf())));
sheet.update();
// Once: a small hop, to show that it moves.
if (!sessionStorage.getItem('lg-sheet-demo:hopped') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  sessionStorage.setItem('lg-sheet-demo:hopped', '1');
  const stop = new AbortController();
  addEventListener('pointerdown', () => stop.abort(), { signal: stop.signal });
  setTimeout(async () => {
    if (stop.signal.aborted) return;
    sheet.setDetent(1);
    setTimeout(() => stop.signal.aborted || sheet.setDetent(0), 260);
  }, 1100);
}
