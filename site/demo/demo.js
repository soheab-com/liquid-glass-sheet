// Outside: a small travel app where everything happens in sheets. Each kind of sheet has a real job here.
import { mountLiquidGlassSheet } from '../../src/index.ts';
import { asset, color, el, icon, keep, kept, lookControls, optionsOf } from '../common.js';

const places = [
  {
    id: 'fjord',
    name: 'Fjord lookout',
    kind: 'Water',
    hours: 4,
    climb: 330,
    text: 'A flat rock high above deep blue water. Go early, before the boats and the people.',
  },
  {
    id: 'waterfall',
    name: 'Moss falls',
    kind: 'Forest',
    hours: 2,
    climb: 140,
    text: 'The path ends on a wooden bridge in the spray. Bring a coat, also when the sun is out.',
  },
  {
    id: 'valley',
    name: 'Granite valley',
    kind: 'Mountains',
    hours: 5,
    climb: 420,
    text: 'Tall pines by a slow river, with walls of stone behind them that turn orange at six.',
  },
  {
    id: 'hills',
    name: 'Green ridge',
    kind: 'Mountains',
    hours: 3,
    climb: 260,
    text: 'Soft grass and sudden cliffs. The clouds come up from below, so keep to the path.',
  },
  {
    id: 'camp',
    name: 'Snow camp',
    kind: 'Mountains',
    hours: 9,
    climb: 1150,
    text: 'Yellow tents on the snow and tea that never stays hot. The stars make up for it.',
  },
  {
    id: 'coast',
    name: 'Coast road',
    kind: 'Water',
    hours: 3,
    climb: 190,
    text: 'Warm stone, wild herbs and a drop to the sea. The last hour of light is the best one.',
  },
  {
    id: 'cliffs',
    name: 'Sea arches',
    kind: 'Water',
    hours: 2,
    climb: 60,
    text: 'Waves have cut doors in the rock here. Look at the tide before you walk down.',
  },
  {
    id: 'lake',
    name: 'Long pier',
    kind: 'Water',
    hours: 1,
    climb: 0,
    text: 'Old planks far into a quiet lake. Sit at the end and let your feet hang.',
  },
];
const photo = (id, small = true) => asset(`photos/${id}${small ? '-s' : ''}.webp`);
const state = kept('outside', { at: 'fjord', saved: ['valley'], plans: [], side: 'right' });
const store = () => keep('outside', state);
const place = (id) => places.find((other) => other.id === id) ?? places[0];
const nice = (date) =>
  new Date(`${date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

// The page behind the sheets --------------------------------------------------------------------------------------------
const views = document.querySelector('.views');
const where = document.querySelector('.where');
function look(id) {
  const { name, kind } = place(id);
  state.at = id;
  store();
  where.querySelector('h1').textContent = name;
  where.querySelector('p').textContent = `${kind}. Tap it in the list, or swipe between places.`;
  let view = views.querySelector(`[data-id="${id}"]`);
  if (!view) {
    view = Object.assign(new Image(), { src: photo(id, false), alt: '' });
    view.dataset.id = id;
    view.style.background = color[id];
    views.append(view);
  }
  for (const other of views.children) other.classList.toggle('on', other === view);
}

let toasting = 0;
function say(text) {
  const box = document.createElement('div');
  box.textContent = text;
  document.querySelector('.toasts').replaceChildren(box);
  clearTimeout(toasting);
  toasting = setTimeout(() => box.remove(), 2400);
}

// What is open comes back after a reload, sheets on sheets included ---------------------------------------------------------
const OPEN = 'lg-sheet-demo:open';
/** Every open sheet, from back to front, with what it takes to open it again. */
const trail = new Map();
/** What the sheet that is being put back looked like. */
let returning = null;
const bodyOf = (sheet) => sheet.element.querySelector('.lg-sheet__body');
function remember() {
  const at = (sheet) => ({ detent: sheet.detent, scroll: bodyOf(sheet).scrollTop });
  const sheets = [...trail].filter(([sheet]) => sheet.isOpen).map(([sheet, about]) => ({ ...at(sheet), ...about() }));
  try {
    sessionStorage.setItem(OPEN, JSON.stringify({ nearby: { ...at(base), kind, text: input.value }, sheets }));
  } catch {
    // Not allowed here.
  }
}
function remembered() {
  try {
    return JSON.parse(sessionStorage.getItem(OPEN));
  } catch {
    return null;
  }
}
function putBack(sheets) {
  const made = (id) => state.plans.find((plan) => plan.id === id);
  const kinds = {
    visit: ({ id, list }) => visit(id, list.map(place)),
    share: ({ id }) => share(id),
    plan: ({ id, plan: old, draft }) => plan(id, made(old), draft),
    manage: ({ plan }) => made(plan) && manage(made(plan)),
    cancel: ({ plan }) => made(plan) && cancel(made(plan)),
    plans,
    glass,
  };
  for (const about of sheets) {
    returning = about;
    kinds[about.name]?.(about);
  }
  returning = null;
}
addEventListener('pagehide', remember);
// Phones may drop a page that is out of sight without another word.
document.addEventListener('visibilitychange', () => document.hidden && remember());

// Sheets ------------------------------------------------------------------------------------------------------------------
const open = new Set();
/** A sheet in the chosen glass, that is gone for good once it closes. `about` tells how to open it again. */
function show(options, about) {
  const sheet = mountLiquidGlassSheet({
    ...optionsOf(),
    ...options,
    ...(returning && { open: 'instant', initial: returning.detent }),
    onClose: () => {
      open.delete(sheet);
      trail.delete(sheet);
      options.onClose?.();
      setTimeout(() => sheet.destroy());
    },
  });
  open.add(sheet);
  trail.set(sheet, about);
  if (returning) bodyOf(sheet).scrollTop = returning.scroll;
  return sheet;
}

/** Fit: as tall as the question. */
function ask({ title, text, yes, act }, about) {
  const box = el(
    '<div class="ask"><h2></h2><p></p><button type="button" class="big danger"></button><button type="button" class="big">Keep it</button></div>',
  );
  box.querySelector('h2').textContent = title;
  box.querySelector('p').textContent = text;
  const [sure, no] = box.querySelectorAll('button');
  sure.textContent = yes;
  const sheet = show({ label: title, content: box, detents: ['fit'] }, about);
  sure.onclick = async () => {
    await sheet.close();
    act();
  };
  no.onclick = () => sheet.close();
}

/** A form on top of another sheet. It keeps what you typed, and stays above the keyboard. */
function plan(id, old, typed) {
  const { name } = place(id);
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const draft = old ?? { place: id, date: tomorrow, people: 2, note: '' };
  const start = typed ?? draft;
  let { people } = start;
  const form = el(`<form>
    <label>Day<input class="field" type="date" name="date" min="${new Date().toISOString().slice(0, 10)}" required></label>
    <div class="step">People<span><button type="button" aria-label="One less">−</button><output></output><button type="button" aria-label="One more">+</button></span></div>
    <label>Note<textarea class="field" name="note" rows="3" maxlength="200" placeholder="Who brings the tea?"></textarea></label>
    <button class="big main">${old ? 'Save' : 'Plan it'}</button></form>`);
  form.date.value = start.date;
  form.note.value = start.note;
  const count = form.querySelector('output');
  count.textContent = people;
  const [less, more] = form.querySelectorAll('.step button');
  const step = (by) => () => {
    people = Math.max(1, Math.min(12, people + by));
    count.textContent = people;
  };
  less.onclick = step(-1);
  more.onclick = step(1);
  const cancel = el('<button type="button" class="barbutton">Cancel</button>');
  const sheet = show(
    {
      label: `Visit ${name}`,
      content: () => form,
      detents: ['large'],
      bar: { title: name, leading: [cancel] },
    },
    () => ({ name: 'plan', id, plan: old?.id, draft: { date: form.date.value, people, note: form.note.value } }),
  );
  cancel.onclick = () => sheet.close();
  form.onsubmit = (event) => {
    event.preventDefault();
    Object.assign(draft, { date: form.date.value, people, note: form.note.value.trim() });
    if (!old) state.plans.push(Object.assign(draft, { id: crypto.randomUUID() }));
    state.plans.sort((a, b) => a.date.localeCompare(b.date));
    store();
    badge();
    changed();
    sheet.close();
    say(old ? 'Saved' : `See you there on ${nice(draft.date).split(' ')[0]}`);
  };
}

/** Peeks: the places before and after it wait at the sides, and a swipe goes to them. */
function visit(id, list = places) {
  let at = Math.max(
    0,
    list.findIndex((other) => other.id === id),
  );
  const card = (index) => {
    const { id, name, text, hours, climb } = list[index];
    const saved = state.saved.includes(id);
    const box = el(`<div class="item"><img alt="" src="${photo(id)}"><h2></h2><p></p>
      <div class="facts"><div><b>${hours} h</b>there and back</div><div><b>${climb} m</b>up</div></div>
      <div class="does"><button type="button" class="main">${icon('calendar')}Plan a visit</button><button type="button" aria-pressed="${saved}" aria-label="Save ${name}">${icon('heart')}</button><button type="button" aria-label="Share ${name}">${icon('share')}</button></div></div>`);
    box.querySelector('h2').textContent = name;
    box.querySelector('p').textContent = text;
    const [go, love, send] = box.querySelectorAll('button');
    go.onclick = () => plan(id);
    love.onclick = () => {
      state.saved = state.saved.includes(id) ? state.saved.filter((other) => other !== id) : [...state.saved, id];
      store();
      changed();
      love.setAttribute('aria-pressed', state.saved.includes(id));
    };
    send.onclick = () => share(id);
    return box;
  };
  look(id);
  const sheet = show(
    {
      label: 'Place',
      content: () => card(at),
      detents: ['medium', 'large'],
      peeks: {
        preview: (index) => card(Number(index)),
        nudge: !returning && { times: 2, key: 'outside' },
        source: {
          current: () => at,
          neighbour: (side) => (list[at + side] ? at + side : undefined),
          head: (index) => {
            const { id, name } = list[Number(index)];
            const head = el(`<span class="peek"><img alt="" src="${photo(id)}"><span></span></span>`);
            head.lastChild.textContent = name;
            return head;
          },
          go: (index) => {
            at = Number(index);
            look(list[at].id);
            sheet.update();
          },
        },
      },
    },
    () => ({ name: 'visit', id: list[at].id, list: list.map(({ id }) => id) }),
  );
}

function share(id) {
  const { name } = place(id);
  const link = `${location.origin}${location.pathname}#${id}`;
  const box = el(
    `<div class="ask"><h2></h2><button type="button" class="big main">Copy the link</button>${navigator.share ? '<button type="button" class="big">Send it with…</button>' : ''}</div>`,
  );
  box.querySelector('h2').textContent = `Share ${name}`;
  const sheet = show({ label: `Share ${name}`, content: box, detents: ['fit'] }, () => ({ name: 'share', id }));
  const [copy, send] = box.querySelectorAll('button');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say('Link copied');
    } catch {
      say('This browser did not allow copying');
    }
    sheet.close();
  };
  if (send)
    send.onclick = () =>
      navigator.share({ title: name, url: link }).then(
        () => sheet.close(),
        () => {},
      );
}

/** Along a side, and it can be dragged to the other one or to the bottom. It remembers where you like it. */
function plans() {
  const box = document.createElement('div');
  const draw = () => {
    if (!state.plans.length)
      return box.replaceChildren(el('<p class="none">Nothing planned yet. Open a place and choose a day.</p>'));
    const list = el('<ul class="places"></ul>');
    for (const made of state.plans) {
      const item = el(
        `<li><button type="button" class="place"><img alt="" src="${photo(made.place)}"><span><b></b><small></small></span>${icon('chevron')}</button></li>`,
      );
      item.querySelector('b').textContent = place(made.place).name;
      item.querySelector('small').textContent =
        `${nice(made.date)}, ${made.people === 1 ? 'alone' : `${made.people} people`}`;
      item.querySelector('button').onclick = () => manage(made);
      list.append(item);
    }
    box.replaceChildren(list);
  };
  draw();
  watching.add(draw);
  const sheet = show(
    {
      label: 'Your visits',
      content: box,
      bar: { title: 'Your visits', close: true },
      placement: state.side,
      movable: ['left', 'right', 'bottom'],
      wide: { from: false },
      onPlacement(place) {
        state.side = place;
        store();
      },
      onClose: () => watching.delete(draw),
    },
    () => ({ name: 'plans' }),
  );
  watching.add(() => sheet.isOpen && sheet.update());
}
function manage(made) {
  const { name } = place(made.place);
  const box = el(
    '<div class="ask"><h2></h2><p></p><button type="button" class="big main">Change it</button><button type="button" class="big">Cancel the visit</button></div>',
  );
  box.querySelector('h2').textContent = name;
  box.querySelector('p').textContent = [nice(made.date), made.note].filter(Boolean).join('. ');
  const sheet = show({ label: name, content: box, detents: ['fit'] }, () => ({ name: 'manage', plan: made.id }));
  const [change, stop] = box.querySelectorAll('button');
  change.onclick = async () => {
    await sheet.close();
    plan(made.place, made);
  };
  stop.onclick = async () => {
    await sheet.close();
    cancel(made);
  };
}
function cancel(made) {
  ask(
    {
      title: `Cancel ${place(made.place).name}?`,
      text: `Your visit on ${nice(made.date)} will be gone.`,
      yes: 'Cancel the visit',
      act() {
        state.plans = state.plans.filter((other) => other !== made);
        store();
        badge();
        changed();
        say('Cancelled');
      },
    },
    () => ({ name: 'cancel', plan: made.id }),
  );
}

/** The glass itself, for every sheet that is open. */
function glass() {
  show(
    {
      label: 'The glass',
      content: lookControls(() => {
        for (const sheet of open) sheet.setOptions(optionsOf());
      }, true),
      detents: ['fit'],
      bar: { title: 'The glass', close: true },
      backdrop: { dim: 0 },
    },
    () => ({ name: 'glass' }),
  );
}

// Nearby: always there, and the page behind it stays usable until it's all the way up -----------------------------------
const watching = new Set();
const changed = () => {
  for (const draw of watching) draw();
};
const nearby = el(
  `<div><label class="find">${icon('search')}<input type="search" placeholder="Find a place" aria-label="Find a place" enterkeyhint="search"></label><div class="kinds" role="group" aria-label="Kind" data-sheet-no-drag></div><ul class="places"></ul></div>`,
);
const input = nearby.querySelector('input');
// A link to a place starts there, but not when it's only the page being loaded again.
const asked = places.find(({ id }) => id === location.hash.slice(1));
const fresh = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
const last = asked && fresh ? null : remembered();
input.value = last?.nearby.text ?? '';
let kind = last?.nearby.kind ?? 'All';
for (const name of ['All', 'Saved', 'Water', 'Mountains', 'Forest']) {
  const button = el(`<button type="button" aria-pressed="${name === kind}">${name}</button>`);
  button.onclick = () => {
    kind = name;
    for (const other of nearby.querySelectorAll('.kinds button')) other.setAttribute('aria-pressed', other === button);
    list();
  };
  nearby.querySelector('.kinds').append(button);
}
function list() {
  const words = input.value.trim().toLowerCase();
  const found = places.filter(
    (other) =>
      (kind === 'All' || other.kind === kind || (kind === 'Saved' && state.saved.includes(other.id))) &&
      `${other.name} ${other.kind} ${other.text}`.toLowerCase().includes(words),
  );
  const items = found.map(({ id, name, kind, hours }) => {
    const item = el(
      `<li><button type="button" class="place"><img alt="" loading="lazy" src="${photo(id)}"><span><b></b><small></small></span>${icon(state.saved.includes(id) ? 'heart' : 'chevron')}</button></li>`,
    );
    item.querySelector('b').textContent = name;
    item.querySelector('small').textContent = `${kind}, ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    item.querySelector('.i').classList.toggle('on', state.saved.includes(id));
    item.querySelector('button').onclick = () => visit(id, found);
    return item;
  });
  nearby
    .querySelector('.places')
    .replaceChildren(
      ...(items.length ? items : [el('<li class="none">No places like that. Try “water” or “snow”.</li>')]),
    );
}
input.oninput = list;
input.onkeydown = (event) => event.key === 'Enter' && input.blur();
watching.add(list);
const base = mountLiquidGlassSheet({
  label: 'Places',
  content: nearby,
  className: 'nearby',
  detents: [128, 'medium', 'large'],
  initial: last?.nearby.detent ?? 1,
  open: last ? 'instant' : true,
  modal: false,
  modalFrom: 2,
  dismissible: false,
  wide: { from: false },
  ...optionsOf(),
  onPaint: ({ height }) => {
    const room = innerHeight - height - where.offsetHeight;
    where.style.opacity = innerWidth >= 900 ? 1 : Math.max(0, Math.min(1, (room + 50) / 80));
  },
});
open.add(base);
input.onfocus = () => base.expand();

const tools = document.querySelector('.tools');
const [back, , calendar, tune] = tools.children;
back.innerHTML = icon('back');
tune.innerHTML = icon('sliders');
function badge() {
  const { length } = state.plans;
  calendar.innerHTML = `${icon('calendar')}${length ? `<b>${length}</b>` : ''}`;
  calendar.setAttribute('aria-label', length === 1 ? 'Your visit' : `Your visits${length ? `, ${length}` : ''}`);
}
badge();
calendar.onclick = plans;
tune.onclick = glass;
list();
look((last ? null : asked?.id) ?? state.at);
if (last) {
  bodyOf(base).scrollTop = last.nearby.scroll;
  putBack(last.sheets);
} else if (asked) visit(asked.id);
