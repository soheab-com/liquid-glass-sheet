// Sample content for the preview.

import type { Content } from './config.js';

export const items = [
  {
    name: 'Groceries',
    icon: '🛒',
    color: '#2f9e5b',
    text: 'Weekly shop, split between the two of you. Usually around 80 euros.',
  },
  { name: 'Rent', icon: '🏠', color: '#3a6ff0', text: 'Paid on the first of every month by bank transfer.' },
  {
    name: 'Gym',
    icon: '🏋️',
    color: '#e0662c',
    text: 'Yearly plan. It renews in March unless you cancel a month before.',
  },
  { name: 'Music', icon: '🎧', color: '#c2368f', text: 'Family plan for four people.' },
];

const make = (html: string): HTMLElement => {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild as HTMLElement;
};

export function itemHead(index: number): HTMLElement {
  const item = items[index];
  const head = make(
    '<span class="sb-head"><span class="sb-head__icon"></span><span class="sb-head__name"></span></span>',
  );
  const icon = head.querySelector<HTMLElement>('.sb-head__icon')!;
  icon.textContent = item.icon;
  icon.style.background = item.color;
  head.querySelector('.sb-head__name')!.textContent = item.name;
  return head;
}

/** An item as the sheet shows it; also drawn whole beside the sheet while swiping. */
export function itemCard(index: number): HTMLElement {
  const item = items[index];
  const element = make('<div class="sb-item"><div class="sb-item__icon"></div><h3></h3><p></p></div>');
  const icon = element.querySelector<HTMLElement>('.sb-item__icon')!;
  icon.textContent = item.icon;
  icon.style.background = item.color;
  element.querySelector('h3')!.textContent = item.name;
  element.querySelector('p')!.textContent = item.text;
  return element;
}

const cache = new Map<string, HTMLElement>();

/** The same element comes back for the same content, so typed text survives a rebuild of the sheet. */
export function content(kind: Content, shown: number): HTMLElement {
  const key = kind === 'item' ? `item-${shown}` : kind;
  const cached = cache.get(key);
  if (cached) return cached;
  let element: HTMLElement;
  if (kind === 'form') {
    element = make(`<form class="sb-form">
      <label>Name<input placeholder="Coffee with Sam"></label>
      <label>Amount<input inputmode="decimal" placeholder="0.00"></label>
      <label>Note<textarea rows="3"></textarea></label>
      <button type="button">Save</button>
    </form>`);
  } else if (kind === 'text') {
    element = make('<div class="sb-note"><p>Your changes are saved. You can close this.</p></div>');
  } else if (kind === 'item') {
    element = itemCard(shown);
  } else {
    const places = [
      'Boathouse',
      'Ridge trail',
      'Farm shop',
      'North shore cabins',
      'Old mill',
      'Pine forest',
      'Lookout',
      'Harbour cafe',
      'Bridge',
      'Waterfall',
      'Campsite',
      'Bakery',
      'Station',
      'Church square',
      'Market',
      'Beach',
    ];
    element = make('<ul class="sb-list"></ul>');
    for (const [i, place] of places.entries()) {
      const li = document.createElement('li');
      li.innerHTML = '<strong></strong><span></span>';
      li.querySelector('strong')!.textContent = place;
      li.querySelector('span')!.textContent = `${(0.4 + i * 0.35).toFixed(1)} km`;
      element.append(li);
    }
  }
  cache.set(key, element);
  return element;
}
