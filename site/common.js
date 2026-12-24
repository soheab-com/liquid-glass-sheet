// What the pages share.
import credits from './photos/credits.json';

/** Photos and fonts lie next to the scripts, whichever page asks for them. */
export const asset = (path) => new URL(path, import.meta.url).href;
export const REPO = 'https://github.com/soheab-com/liquid-glass-sheet';
export const color = Object.fromEntries(credits.map((photo) => [photo.id, photo.color]));
export const credit = `Photos from Unsplash by ${new Intl.ListFormat('en').format(credits.map(({ by }) => by))}.`;

export function el(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}
const paths = {
  heart:
    '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/>',
  calendar:
    '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  share:
    '<path d="M12 15V4M8 7.500 12 3.500l4 4M6 11.500v6a2.500 2.500 0 0 0 2.500 2.500h7a2.500 2.500 0 0 0 2.500-2.500v-6"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  sliders:
    '<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.600"/><circle cx="8" cy="16" r="2.600"/>',
  bin: '<path d="M5 7h14M10 4h4M7 7l.8 11a2 2 0 0 0 2 2h4.400a2 2 0 0 0 2-2L17 7"/>',
  chevron: '<path d="m9.500 6 6 6-6 6"/>',
  back: '<path d="m14.500 6-6 6 6 6"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
};
export const icon = (name) =>
  `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

export function kept(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(`lg-sheet-demo:${key}`)) };
  } catch {
    return { ...fallback };
  }
}
export function keep(key, value) {
  try {
    localStorage.setItem(`lg-sheet-demo:${key}`, JSON.stringify(value));
  } catch {
    // Then it's only for now.
  }
}

// How the sheets look. Chosen on the start page or in the demo, and the same on both. -----------------------------------
export const plain = {
  transparency: 34,
  blur: 20,
  radius: 30,
  damping: 0.85,
  theme: 'auto',
  refraction: false,
  float: true,
  back: 'open',
  tilt: false,
};
export const look = kept('look', plain);
export const optionsOf = ({ transparency, blur, radius, damping, theme, refraction, float, back, tilt } = look) => {
  const spring = { response: 0.38, dampingRatio: damping };
  return {
    glass: { transparency, blur, radius: `${radius}px`, theme, refraction },
    springs: { open: spring, detent: spring },
    float,
    stepBack: back === 'none' ? false : { start: back, scale: 0.1, offset: 14, radius: 28, tilt: tilt ? 5 : 0 },
  };
};
/** Controls for the look, that change a sheet while it's open. */
export function lookControls(changed, all = false) {
  const box = el('<div class="tune"></div>');
  const set = (change) => {
    Object.assign(look, change);
    keep('look', look);
    changed();
  };
  const slider = (key, label, min, max, step, show) => {
    const row = el(
      `<label class="slide"><span>${label}</span><output></output><input type="range" min="${min}" max="${max}" step="${step}"></label>`,
    );
    const input = row.querySelector('input');
    const draw = () => {
      input.value = look[key];
      row.querySelector('output').textContent = show(look[key]);
    };
    input.oninput = () => {
      set({ [key]: Number(input.value) });
      draw();
    };
    draw();
    return row;
  };
  const draw = () => {
    box.replaceChildren(
      slider('transparency', 'Clear', 0, 100, 1, (value) => `${value}%`),
      slider('blur', 'Frost', 0, 50, 1, (value) => `${value}px`),
      slider('radius', 'Corners', 0, 48, 1, (value) => `${value}px`),
      slider('damping', 'Bounce', 0.5, 1, 0.05, (value) =>
        value === 1 ? 'none' : `${Math.round((1 - value) * 200)}%`,
      ),
    );
    const line = (key, label, detail) => {
      const row = el(
        `<label class="line"><span>${label}<small>${detail}</small></span><input type="checkbox"></label>`,
      );
      row.querySelector('input').checked = look[key];
      row.querySelector('input').onchange = (event) => set({ [key]: event.target.checked });
      return row;
    };
    const back = el(
      '<div class="group"><b>The page behind</b><div class="seg" role="group" aria-label="The page behind"></div></div>',
    );
    for (const [value, label] of [
      ['none', 'Stays'],
      ['top', 'Back at the top'],
      ['open', 'Back all along'],
    ]) {
      const button = el(`<button type="button" aria-pressed="${look.back === value}">${label}</button>`);
      button.onclick = () => {
        set({ back: value });
        draw();
      };
      back.lastChild.append(button);
    }
    box.append(
      line('float', 'Float while it’s low', 'It grows to the edges on its way up'),
      back,
      line('tilt', 'Lean back', 'The page tips away in depth'),
    );
    if (all) {
      const seg = el('<div class="seg" role="group" aria-label="Theme"></div>');
      for (const [value, label] of [
        ['auto', 'Auto'],
        ['light', 'Light'],
        ['dark', 'Dark'],
      ]) {
        const button = el(`<button type="button" aria-pressed="${look.theme === value}">${label}</button>`);
        button.onclick = () => {
          set({ theme: value });
          draw();
        };
        seg.append(button);
      }
      const bend = el(
        '<label class="line"><span>Bend what’s behind the edge<small>Like a lens. Heavier for older phones</small></span><input type="checkbox"></label>',
      );
      bend.querySelector('input').checked = look.refraction;
      bend.querySelector('input').onchange = (event) => set({ refraction: event.target.checked });
      const again = el('<button type="button" class="quiet">Back to normal</button>');
      again.onclick = () => {
        set(plain);
        draw();
      };
      box.append(seg, bend, again);
    }
  };
  draw();
  return box;
}
