// The live examples, their controls, the contents and the copy buttons.
import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import { mountLiquidGlassSheet } from '../../src/index.ts';
import { asset, credit, el } from '../common.js';
import { stay } from '../stay.ts';

hljs.registerLanguage('ts', typescript);
document.querySelector('.credit').textContent = credit;

// A phone for each example ---------------------------------------------------------------------------------------------
const photo = (id) => asset(`photos/${id}-s.webp`);
function phone(figure, id, title, button = 'Open') {
  const box = el(
    `<div class="phone"><div class="inside" data-sheet-refract><img alt="" src="${photo(id)}"><b></b><button type="button"></button></div></div>`,
  );
  box.querySelector('b').textContent = title;
  box.querySelector('button').textContent = button;
  figure.prepend(box);
  const inside = box.querySelector('.inside');
  let sheet = null;
  /** Make the sheet, now and each time the button is pressed after it closed. */
  const run = (make) => {
    const start = () => {
      if (sheet?.isOpen) return;
      sheet?.destroy();
      sheet = make();
    };
    box.querySelector('button').onclick = start;
    start();
    return () => sheet;
  };
  return { box, inside, run, base: { container: box, lockScroll: false, stepBack: { targets: () => [inside] } } };
}
const rows = (list) => {
  const made = el('<ul class="rows"></ul>');
  for (const [name, more] of list) {
    const item = el('<li><b></b><span></span></li>');
    item.firstChild.textContent = name;
    item.lastChild.textContent = more;
    made.append(item);
  }
  return made;
};
const places = [
  ['Fjord lookout', '4 h'],
  ['Moss falls', '2 h'],
  ['Granite valley', '5 h'],
  ['Green ridge', '3 h'],
  ['Snow camp', '9 h'],
  ['Coast road', '3 h'],
  ['Sea arches', '2 h'],
  ['Long pier', '1 h'],
  ['Old mill', '2 h'],
  ['Pine forest', '3 h'],
  ['Bird hide', '1 h'],
  ['Boathouse', '1 h'],
  ['Lighthouse', '4 h'],
  ['High bridge', '2 h'],
];
const card = (html) => el(`<div class="sheet-card">${html}</div>`);

// Controls, and code that changes with them ----------------------------------------------------------------------------
function knobs(figure, ...list) {
  const box = el('<div class="knobs"></div>');
  box.append(...list);
  figure.append(box);
}
function slide(label, min, max, step, value, show, change) {
  const row = el(
    `<label class="slide"><span>${label}</span><output></output><input type="range" min="${min}" max="${max}" step="${step}"></label>`,
  );
  const input = row.querySelector('input');
  input.value = value;
  const draw = () => {
    row.querySelector('output').textContent = show(Number(input.value));
  };
  input.oninput = () => {
    draw();
    change(Number(input.value));
  };
  draw();
  return row;
}
function check(label, on, change, detail = '') {
  const row = el(
    `<label class="line"><span>${label}${detail ? `<small>${detail}</small>` : ''}</span><input type="checkbox"></label>`,
  );
  const input = row.querySelector('input');
  input.checked = on;
  input.onchange = () => change(input.checked, input);
  return row;
}
function choice(label, options, value, change) {
  const group = el(
    `<div class="group"><span>${label}</span><div class="seg" role="group" aria-label="${label}"></div></div>`,
  );
  for (const [id, text] of options) {
    const button = el(`<button type="button" aria-pressed="${id === value}">${text}</button>`);
    button.onclick = () => {
      for (const other of group.lastChild.children) other.setAttribute('aria-pressed', other === button);
      change(id);
    };
    group.lastChild.append(button);
  }
  return group;
}
const act = (label, run) =>
  Object.assign(el('<button type="button" class="act"></button>'), { textContent: label, onclick: run });
const code = (name, text) => {
  document.querySelector(`[data-code="${name}"] code`).innerHTML = hljs.highlight(text, { language: 'ts' }).value;
};
const write = (label, lines) =>
  `mountLiquidGlassSheet({\n  label: '${label}',\n  content,\n${lines
    .filter(Boolean)
    .map((line) => `  ${line}`)
    .join('\n')}${lines.some(Boolean) ? '\n' : ''}});`;

const examples = {
  first(figure) {
    const { base, run } = phone(figure, 'fjord', 'Fjord lookout');
    run(() => mountLiquidGlassSheet({ ...base, label: 'Places', content: rows(places) }));
  },
  heights(figure) {
    const { base, run } = phone(figure, 'coast', 'Coast road');
    let positions = [120, 240, 360, 'large'];
    const set = { stops: 'detents', flick: 'ends' };
    const options = () => ({ detents: positions, ...set });
    const sheet = run(() =>
      mountLiquidGlassSheet({ ...base, ...options(), initial: 1, label: 'Places', content: rows(places) }),
    );
    const list = el('<div class="group"><b>Stops at</b><div class="spots"></div></div>');
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      const spots = list.lastChild;
      spots.replaceChildren(
        ...positions.map((at) => {
          const top = at === 'large';
          const spot = el(
            `<button type="button" aria-label="${top ? 'The top' : `Remove ${at} pixels`}">${at}${top ? '' : ' ×'}</button>`,
          );
          spot.disabled = top;
          spot.onclick = () => {
            positions = positions.filter((other) => other !== at);
            draw();
          };
          return spot;
        }),
      );
      const add = el('<button type="button">Add one</button>');
      // In the widest space that's left.
      add.onclick = () => {
        const all = [0, ...positions.filter((at) => at !== 'large'), 500];
        const spaces = all.slice(1).map((at, i) => ({ low: all[i], high: at }));
        const { low, high } = spaces.sort((a, b) => b.high - b.low - (a.high - a.low))[0];
        positions = [...positions.slice(0, -1), Math.round((low + high) / 20) * 10]
          .sort((a, b) => a - b)
          .concat('large');
        draw();
      };
      if (positions.length < 7) spots.append(add);
      code(
        'heights',
        write('Places', [
          `detents: [${positions.map((at) => (at === 'large' ? "'large'" : at)).join(', ')}],`,
          set.stops === 'detents' && "stops: 'detents',",
          set.flick !== 'ends' && `flick: '${set.flick}',`,
        ]),
      );
    };
    const to = (key) => (value) => {
      set[key] = value;
      draw();
    };
    knobs(
      figure,
      list,
      choice(
        'In between',
        [
          ['detents', 'To the nearest'],
          ['anywhere', 'Stays there'],
        ],
        set.stops,
        to('stops'),
      ),
      choice(
        'A fast swipe',
        [
          ['ends', 'All the way'],
          ['next', 'One stop'],
          ['none', 'Nothing'],
        ],
        set.flick,
        to('flick'),
      ),
    );
    draw();
  },
  floating(figure) {
    const { base, run } = phone(figure, 'cliffs', 'Sea arches');
    const set = { gap: 10, radius: 36 };
    const sheet = run(() =>
      mountLiquidGlassSheet({
        ...base,
        float: { ...set },
        glass: { radius: '26px', transparency: 22 },
        stepBack: { ...base.stepBack, start: 'open' },
        label: 'Places',
        content: rows(places),
      }),
    );
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions({ float: { ...set } });
      code(
        'floating',
        write('Places', [
          `float: { gap: ${set.gap}, radius: ${set.radius} },`,
          "glass: { radius: '26px' },   // its corners at the top",
        ]),
      );
    };
    const to = (key) => (value) => {
      set[key] = value;
      draw();
    };
    let up = false;
    knobs(
      figure,
      slide('Space', 0, 24, 1, set.gap, (v) => `${v}px`, to('gap')),
      slide('Corners', 0, 60, 1, set.radius, (v) => `${v}px`, to('radius')),
      act('Up and down', () => {
        if (!sheet()?.isOpen) return;
        up = !up;
        sheet().setDetent(up ? 1 : 0);
      }),
    );
    draw();
  },
  back(figure) {
    const { base, run } = phone(figure, 'valley', 'Granite valley');
    const set = { start: 'open', scale: 14, tilt: 6, dim: 0, placement: 'bottom' };
    const options = () => ({
      stepBack: {
        ...base.stepBack,
        start: set.start,
        scale: set.scale / 100,
        tilt: set.tilt,
        dim: set.dim / 100,
        radius: 30,
      },
    });
    const sheet = run(() =>
      mountLiquidGlassSheet({
        ...base,
        ...options(),
        backdrop: { dim: 0.12 },
        size: '240px',
        placement: set.placement,
        label: 'Places',
        content: rows(places),
      }),
    );
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      code(
        'back',
        write('Places', [
          'stepBack: {',
          `  start: '${set.start}',`,
          `  scale: ${set.scale / 100},`,
          set.tilt && `  tilt: ${set.tilt},`,
          set.dim && `  dim: ${set.dim / 100},`,
          '},',
        ]),
      );
    };
    const to = (key) => (value) => {
      set[key] = value;
      draw();
    };
    knobs(
      figure,
      choice(
        'Begins',
        [
          ['open', 'Right away'],
          ['top', 'Near the top'],
        ],
        set.start,
        to('start'),
      ),
      slide('Distance', 0, 40, 1, set.scale, (v) => `${v}%`, to('scale')),
      slide('Lean', 0, 14, 1, set.tilt, (v) => `${v}°`, to('tilt')),
      slide('Dark', 0, 60, 5, set.dim, (v) => `${v}%`, to('dim')),
      choice(
        'The sheet',
        [
          ['bottom', 'Bottom'],
          ['left', 'Left'],
          ['center', 'Middle'],
          ['right', 'Right'],
        ],
        set.placement,
        (id) => {
          set.placement = id;
          if (sheet()?.isOpen) sheet().moveTo(id);
        },
      ),
    );
    draw();
  },
  sides(figure) {
    const { base, run } = phone(figure, 'fjord', 'Fjord lookout');
    const set = { placement: 'right', size: 250, movable: true };
    const options = () => ({ size: `${set.size}px`, movable: set.movable && ['left', 'center', 'right', 'bottom'] });
    const sheet = run(() =>
      mountLiquidGlassSheet({
        ...base,
        ...options(),
        placement: set.placement,
        label: 'Places',
        content: rows(places),
        onPlacement(place) {
          set.placement = place;
          draw();
        },
      }),
    );
    const names = { left: 'Left', center: 'Middle', right: 'Right', bottom: 'Bottom' };
    const where = choice('Place', Object.entries(names), set.placement, (id) => {
      set.placement = id;
      if (sheet()?.isOpen) sheet().moveTo(id);
      else draw();
    });
    const draw = () => {
      for (const button of where.querySelectorAll('button'))
        button.setAttribute('aria-pressed', button.textContent === names[set.placement]);
      code(
        'sides',
        write('Places', [
          `placement: '${set.placement}',`,
          set.placement !== 'bottom' && `size: '${set.size}px',`,
          set.movable && 'movable: true,',
        ]),
      );
    };
    const change = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      draw();
    };
    knobs(
      figure,
      where,
      slide(
        'Size',
        200,
        320,
        5,
        set.size,
        (v) => `${v}px`,
        (value) => {
          set.size = value;
          change();
        },
      ),
      check(
        'Can be dragged',
        set.movable,
        (on) => {
          set.movable = on;
          change();
        },
        'Pull it to another side',
      ),
    );
    draw();
  },
  map(figure) {
    const { base, inside } = phone(figure, 'lake', 'Long pier', 'Wave');
    const button = inside.querySelector('button');
    let waves = 0;
    button.onclick = () => {
      waves++;
      button.textContent = waves === 1 ? 'Waved once' : `Waved ${waves} times`;
    };
    mountLiquidGlassSheet({
      ...base,
      label: 'Nearby',
      content: rows(places),
      detents: [110, 'medium', 'large'],
      modal: false,
      modalFrom: 2,
      dismissible: false,
      bar: { title: 'Nearby' },
    });
  },
  bar(figure) {
    const { base, run } = phone(figure, 'hills', 'Green ridge');
    run(() => {
      const cancel = el('<button type="button" class="barbutton">Cancel</button>');
      const sheet = mountLiquidGlassSheet({
        ...base,
        label: 'Move to',
        content: rows(places.map(([name]) => [name, ''])),
        bar: { title: 'Move to', leading: [cancel], close: true },
      });
      cancel.onclick = () => sheet.close();
      return sheet;
    });
  },
  peeks(figure) {
    const { base, inside, run } = phone(figure, 'waterfall', 'Places');
    const items = [
      ['waterfall', 'Moss falls', 'A wooden bridge in the spray. Bring a coat, also when the sun is out.'],
      ['valley', 'Granite valley', 'Tall pines by a slow river, and walls that turn orange at six.'],
      ['cliffs', 'Sea arches', 'Waves cut doors in the rock here. Look at the tide first.'],
      ['camp', 'Snow camp', 'Yellow tents, and tea that never stays hot.'],
    ];
    let shown = 0;
    const draw = (id) =>
      card(`<img alt="" src="${photo(items[id][0])}"><h3>${items[id][1]}</h3><p>${items[id][2]}</p>`);
    run(() => {
      const sheet = mountLiquidGlassSheet({
        ...base,
        label: 'Places',
        content: () => draw(shown),
        peeks: {
          preview: (id) => draw(Number(id)),
          nudge: { times: 3, key: 'docs' },
          source: {
            current: () => shown,
            neighbour: (side) => (items[shown + side] ? shown + side : undefined),
            head: (id) => Object.assign(document.createElement('strong'), { textContent: items[Number(id)][1] }),
            go(id) {
              shown = Number(id);
              inside.querySelector('img').src = photo(items[shown][0]);
              sheet.update();
            },
          },
        },
      });
      return sheet;
    });
  },
  stack(figure) {
    const { base, run } = phone(figure, 'camp', 'Snow camp');
    run(() => {
      const content = card(
        '<h3>Snow camp</h3><p>Yellow tents on the snow, 1150 metres up.</p><button type="button">Remove this place</button>',
      );
      content.querySelector('button').onclick = () => {
        const buttons = card(
          '<h3>Remove Snow camp?</h3><p>Nothing really happens here.</p><button type="button" class="strong">Remove</button><button type="button">Keep it</button>',
        );
        const question = mountLiquidGlassSheet({
          ...base,
          label: 'Remove Snow camp?',
          content: buttons,
          detents: ['fit'],
          onClose: () => setTimeout(() => question.destroy()),
        });
        for (const button of buttons.querySelectorAll('button')) button.onclick = () => question.close();
      };
      return mountLiquidGlassSheet({ ...base, label: 'Snow camp', content });
    });
  },
  form(figure) {
    const { base, run } = phone(figure, 'cliffs', 'Sea arches');
    const form = card(
      '<label>Name<input class="field" autocomplete="off"></label><label>Note<input class="field" autocomplete="off" placeholder="Who brings the tea?"></label><button type="button" class="strong">Plan it</button>',
    );
    run(() => {
      const sheet = mountLiquidGlassSheet({
        ...base,
        label: 'Plan a visit',
        content: () => form,
        detents: ['large'],
        bar: { title: 'Plan a visit', close: true },
      });
      form.querySelector('button').onclick = () => sheet.close();
      return sheet;
    });
  },
  wide(figure) {
    const { box, base, run } = phone(figure, 'valley', 'Granite valley');
    let layout = 'card';
    let gestures = false;
    // The example is as wide as you make it, so it changes earlier than a real screen would.
    const from = 460;
    const options = () => ({ wide: { layout, from, gestures, width: layout === 'card' ? '340px' : '280px' } });
    const make = () =>
      mountLiquidGlassSheet({
        ...base,
        ...options(),
        label: 'Places',
        content: rows(places.slice(0, 6)),
        bar: { title: 'Places', close: true },
      });
    const sheet = run(make);
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      code(
        'wide',
        write('Places', ['wide: {', `  layout: '${layout}',`, '  from: 700,', gestures && '  gestures: true,', '},']),
      );
    };
    const room = figure.clientWidth - 48;
    box.classList.add('widening');
    const size = (share) => {
      box.style.width = `${Math.round(300 + (Math.max(300, room) - 300) * (share / 100))}px`;
    };
    size(100);
    knobs(
      figure,
      ...(room > from
        ? [slide('Width', 0, 100, 1, 100, () => `${box.offsetWidth}px`, size)]
        : [el('<p>Your screen is narrow, so this stays a bottom sheet. Turn your phone, or look on a computer.</p>')]),
      choice(
        'Becomes',
        [
          ['card', 'A card'],
          ['panel', 'A panel'],
        ],
        layout,
        (id) => {
          layout = id;
          draw();
        },
      ),
      check('Keep the dragging', gestures, (on) => {
        gestures = on;
        draw();
      }),
    );
    draw();
  },
  glass(figure) {
    const { base, run } = phone(figure, 'fjord', 'Fjord lookout');
    const set = { theme: 'auto', transparency: 40, blur: 16, radius: 34, refraction: true, adapt: true };
    const options = () => ({ glass: { ...set, radius: `${set.radius}px` } });
    const sheet = run(() => mountLiquidGlassSheet({ ...base, ...options(), label: 'Places', content: rows(places) }));
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      code(
        'glass',
        write('Places', [
          'glass: {',
          set.theme !== 'auto' && `  theme: '${set.theme}',`,
          `  transparency: ${set.transparency},`,
          `  blur: ${set.blur},`,
          `  radius: '${set.radius}px',`,
          set.refraction && '  refraction: true,',
          !set.adapt && '  adapt: false,',
          '},',
        ]),
      );
    };
    const to = (key) => (value) => {
      set[key] = value;
      draw();
    };
    knobs(
      figure,
      slide('Clear', 0, 100, 1, set.transparency, (v) => `${v}%`, to('transparency')),
      slide('Frost', 0, 50, 1, set.blur, (v) => `${v}px`, to('blur')),
      slide('Corners', 0, 48, 1, set.radius, (v) => `${v}px`, to('radius')),
      choice(
        'Theme',
        [
          ['auto', 'Auto'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ],
        set.theme,
        to('theme'),
      ),
      check('Bend the edge', set.refraction, to('refraction')),
      check('Keep it readable', set.adapt, to('adapt'), 'Text and tint follow what’s behind'),
    );
    draw();
  },
  motion(figure) {
    const { base, run } = phone(figure, 'coast', 'Coast road');
    const set = { response: 0.45, dampingRatio: 0.65, rubberBand: 0.55 };
    const options = () => {
      const spring = { response: set.response, dampingRatio: set.dampingRatio };
      return { springs: { open: spring, detent: spring }, rubberBand: set.rubberBand };
    };
    const sheet = run(() => mountLiquidGlassSheet({ ...base, ...options(), label: 'Places', content: rows(places) }));
    let up = false;
    const move = () => {
      if (!sheet()?.isOpen) return;
      up = !up;
      sheet().setDetent(up ? 1 : 0);
    };
    const draw = () => {
      if (sheet()?.isOpen) sheet().setOptions(options());
      code(
        'motion',
        `const spring = { response: ${set.response}, dampingRatio: ${set.dampingRatio} };\n${write('Places', ['springs: { open: spring, detent: spring },', set.rubberBand !== 0.55 && `rubberBand: ${set.rubberBand},`])}`,
      );
    };
    const to = (key) => (value) => {
      set[key] = value;
      draw();
    };
    knobs(
      figure,
      slide('Time', 0.15, 1, 0.05, set.response, (v) => `${v} s`, to('response')),
      slide('Damping', 0.4, 1, 0.05, set.dampingRatio, String, to('dampingRatio')),
      slide('Give', 0, 1, 0.05, set.rubberBand, String, to('rubberBand')),
      act('Move it', move),
    );
    draw();
  },
  control(figure) {
    const { base, inside, run } = phone(figure, 'valley', 'Granite valley');
    const status = el('<p class="status" role="status"></p>');
    const title = inside.querySelector('b');
    const sheet = run(() =>
      mountLiquidGlassSheet({
        ...base,
        label: 'Places',
        content: rows(places),
        onPaint({ height, lift }) {
          status.textContent = `${Math.round(height)} px tall, lift ${lift.toFixed(2)}`;
          title.style.opacity = 1 - lift;
        },
      }),
    );
    knobs(
      figure,
      status,
      act('sheet.open()', () => sheet().open()),
      act('sheet.expand()', () => sheet().isOpen && sheet().expand()),
      act('sheet.setDetent(0)', () => sheet().isOpen && sheet().setDetent(0)),
      act('sheet.close()', () => sheet().close()),
    );
  },
};

// Each example starts when it comes near. -----------------------------------------------------------------------------
const waiting = new Set(document.querySelectorAll('[data-live]'));
function begin(figure) {
  if (!waiting.delete(figure)) return;
  near.unobserve(figure);
  examples[figure.dataset.live](figure);
  // An opening sheet takes the focus, which belongs to whoever is reading.
  if (figure.contains(document.activeElement)) document.activeElement.blur();
}
const near = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) begin(target);
  },
  { rootMargin: '500px' },
);
for (const figure of waiting) near.observe(figure);
/** Examples get their height when they start. Everything above a section has to have it, or a jump there misses. */
function beginAbove(section) {
  for (const figure of [...waiting])
    if (
      section.compareDocumentPosition(figure) &
      (Node.DOCUMENT_POSITION_PRECEDING | Node.DOCUMENT_POSITION_CONTAINED_BY)
    )
      begin(figure);
}

for (const button of document.querySelectorAll('.copy'))
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.previousElementSibling.textContent);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select it instead';
    }
    setTimeout(() => {
      button.textContent = 'Copy';
    }, 1600);
  });

const tabs = [...document.querySelectorAll('[role=tab]')];
for (const [at, tab] of tabs.entries()) {
  const choose = (chosen) => {
    for (const other of tabs) {
      const on = other === chosen;
      other.setAttribute('aria-selected', on);
      other.tabIndex = on ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !on;
    }
  };
  tab.onclick = () => choose(tab);
  tab.onkeydown = ({ key }) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[key];
    if (!by) return;
    const next = tabs[(at + by + tabs.length) % tabs.length];
    choose(next);
    next.focus();
  };
}

stay('docs', '.contents > none', '[role=tab]');

// The contents, and where you are in them. ----------------------------------------------------------------------------
const wide = matchMedia('(min-width: 1000px)');
const contents = document.querySelector('.contents details');
const where = contents.querySelector('.where');
const fold = () => {
  contents.open = wide.matches;
};
wide.addEventListener('change', fold);
fold();
const links = new Map();
for (const section of document.querySelectorAll('main > section')) {
  const heading = section.querySelector('h2');
  if (!heading) continue;
  const link = Object.assign(document.createElement('a'), { href: `#${section.id}`, textContent: heading.textContent });
  const item = document.createElement('li');
  item.append(link);
  contents.querySelector('ol').append(item);
  links.set(section, link);
  const self = Object.assign(document.createElement('a'), {
    href: `#${section.id}`,
    className: 'self',
    textContent: '#',
  });
  self.setAttribute('aria-label', `Link to ${heading.textContent}`);
  heading.append(self);
  link.addEventListener('click', () => {
    beginAbove(section);
    if (!wide.matches) contents.open = false;
  });
}
addEventListener('pointerdown', ({ target }) => {
  if (!wide.matches && contents.open && !contents.contains(target)) contents.open = false;
});
addEventListener('keydown', ({ key }) => {
  if (key !== 'Escape' || wide.matches || !contents.open) return;
  contents.open = false;
  contents.querySelector('summary').focus();
});
contents.addEventListener('toggle', () => {
  if (contents.open && !wide.matches) contents.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
});
const seen = new Set();
const reading = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) isIntersecting ? seen.add(target) : seen.delete(target);
    const first = [...links.keys()].find((section) => seen.has(section));
    where.textContent = links.get(first)?.textContent ?? 'On this page';
    for (const [section, link] of links)
      if (section === first) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
  },
  { rootMargin: '-160px 0px -45% 0px' },
);
for (const section of links.keys()) reading.observe(section);
const asked = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
if (asked) {
  beginAbove(asked);
  requestAnimationFrame(() => asked.scrollIntoView({ behavior: 'instant' }));
}
