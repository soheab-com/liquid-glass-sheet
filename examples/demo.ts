import { bendEdge, type LiquidGlassSheetOptions, mountLiquidGlassSheet, type SheetItemId } from '../src/index.js';

const filler = document.querySelector('.filler')!;
for (let i = 1; i <= 40; i++) filler.insertAdjacentHTML('beforeend', `<li>Something on the page, row ${i}</li>`);

function el(html: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild as HTMLElement;
}

const list = (count: number) =>
  el(`<ul class="demo-list">${Array.from({ length: count }, (_, i) => `<li>Row ${i + 1}</li>`).join('')}</ul>`);

const items = [
  { name: 'Groceries', icon: '🛒', color: '#2f9e5b', text: 'Weekly shop, split between the two of you.' },
  { name: 'Rent', icon: '🏠', color: '#3a6ff0', text: 'Paid on the first of every month.' },
  { name: 'Gym', icon: '🏋️', color: '#e0662c', text: 'Yearly plan, renews in March.' },
  { name: 'Music', icon: '🎧', color: '#c2368f', text: 'Family plan for four people.' },
];
let shown = 0;
const itemCard = (index: number) => {
  const item = items[index];
  return el(
    `<div class="demo-item"><div class="demo-item__icon" style="background:${item.color}">${item.icon}</div><h2>${item.name}</h2><p class="demo-text">${item.text}</p></div>`,
  );
};

const demos: Record<string, () => LiquidGlassSheetOptions> = {
  basic: () => ({
    label: 'Medium and large',
    content: el(
      `<div><p class="demo-text">Opens at half height. Drag it up for the full sheet; the page behind steps back. Drag down or tap outside to close it.</p></div>`,
    ).appendChild(list(30)).parentElement!,
  }),
  fit: () => ({
    label: 'Fits its content',
    detents: ['fit'],
    content: el(
      `<div><p class="demo-text">This one is exactly as tall as what's in it.</p><button class="demo-button">Fine</button></div>`,
    ),
  }),
  custom: () => ({
    label: 'Custom heights',
    detents: [160, '45%', (viewport) => viewport - 120],
    content: el(
      `<div><p class="demo-text">Three heights: 160 pixels, 45% of the screen, and 120 pixels short of the top.</p></div>`,
    ),
  }),
  bar: () => ({
    label: 'With a bar',
    bar: { title: 'Edit list', leading: [el('<button class="bar-link">Cancel</button>')], close: true },
    content: list(40),
  }),
  form: () => ({
    label: 'A form',
    detents: ['large'],
    bar: { title: 'New expense', close: 'Close' },
    content: el(`<form>
      <label class="demo-field">Name<input autofocus placeholder="Coffee"></label>
      <label class="demo-field">Amount<input inputmode="decimal" placeholder="0.00"></label>
      <label class="demo-field">Note<textarea rows="4"></textarea></label>
    </form>`),
  }),
  map: () => ({
    label: 'Places nearby',
    modal: false,
    modalFrom: 2,
    detents: [120, 'medium', 'large'],
    dismissible: false,
    bar: { title: 'Places nearby' },
    content: list(25),
  }),
  stack: () => ({
    label: 'Sheet on a sheet',
    content: (() => {
      const box = el(
        `<div><p class="demo-text">Open another sheet from here. This one steps back behind it.</p><button class="demo-button">Open another</button></div>`,
      );
      box.querySelector('button')!.onclick = () =>
        mountLiquidGlassSheet({ label: 'Second sheet', detents: ['medium', 'large'], content: list(20) });
      return box;
    })(),
  }),
  peeks: () => ({
    label: 'Items',
    detents: ['medium', 'large'],
    content: () => itemCard(shown),
    peeks: {
      // The items beside it are drawn whole, so a swipe moves cards and nothing inside them.
      preview: (id) => itemCard(Number(id)),
      // A demo page: show the nudge every time rather than only the first three.
      nudge: { key: 'demo', times: Number.POSITIVE_INFINITY },
      source: {
        current: () => shown,
        neighbour: (side) => (shown + side >= 0 && shown + side < items.length ? shown + side : undefined),
        head: (id: SheetItemId) => {
          const item = items[Number(id)];
          return el(
            `<span class="demo-head"><span style="background:${item.color}">${item.icon}</span><span>${item.name}</span></span>`,
          );
        },
        go: (id) => {
          shown = Number(id);
          sheet?.update();
        },
      },
    },
  }),
  panel: () => ({
    label: 'Filters',
    wide: { layout: 'panel' },
    bar: { title: 'Filters', close: true },
    content: list(15),
  }),
  gestures: () => ({
    label: 'Wide card you can drag',
    wide: { layout: 'card', gestures: true },
    content: el(`<p class="demo-text">On a wide screen this card keeps its heights and can be dragged.</p>`),
  }),
  dark: () => ({
    label: 'Dark and clear',
    glass: { theme: 'dark', transparency: 75, blur: 30, refraction: true },
    content: el(`<p class="demo-text">Dark glass, mostly clear, with the edge bending what's behind it.</p>`),
  }),
  locked: () => ({
    label: "Can't be swiped away",
    dismissible: false,
    detents: ['fit'],
    content: (() => {
      const box = el(
        `<div><p class="demo-text">Swiping down only stretches it. Use the button.</p><button class="demo-button">Done</button></div>`,
      );
      box.querySelector('button')!.onclick = () => void sheet?.close();
      return box;
    })(),
  }),
};

let sheet: ReturnType<typeof mountLiquidGlassSheet> | undefined;
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-demo]')) {
  button.addEventListener('click', () => {
    sheet = mountLiquidGlassSheet({ ...demos[button.dataset.demo!](), onClose: (closed) => closed.destroy() });
  });
}
Object.assign(window, { sheets: { bendEdge, mountLiquidGlassSheet } });
