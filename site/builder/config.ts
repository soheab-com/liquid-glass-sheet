// The builder's settings: their defaults, the controls that change them, and how they're kept in the URL and in
// localStorage. The controls are listed here once; app.ts draws them and code.ts turns the settings into code.

export type Content = 'list' | 'form' | 'item' | 'text';

export interface Config {
  content: Content;
  placement: 'bottom' | 'left' | 'right' | 'center';
  size: number;
  movable: boolean;
  stops: 'anywhere' | 'detents';
  flick: 'ends' | 'next' | 'none';
  float: boolean;
  medium: boolean;
  large: boolean;
  fit: boolean;
  custom: number;
  initial: number;
  dismissible: boolean;
  modal: boolean;
  modalFrom: number;
  dim: number;
  stepBack: boolean;
  stepScale: number;
  stepStart: 'top' | 'open';
  stepTilt: number;
  grabber: boolean;
  theme: 'auto' | 'light' | 'dark';
  tint: string;
  transparency: number;
  blur: number;
  radius: number;
  rim: boolean;
  adapt: boolean;
  refraction: boolean;
  bar: boolean;
  barTitle: string;
  barClose: boolean;
  peeks: boolean;
  nudge: boolean;
  wideLayout: 'card' | 'panel';
  wideFrom: number;
  wideGestures: boolean;
  response: number;
  damping: number;
  rubberBand: number;
  accent: string;
  css: string;
}

export const defaults: Config = {
  content: 'list',
  placement: 'bottom',
  size: 0,
  movable: false,
  stops: 'anywhere',
  flick: 'ends',
  float: false,
  medium: true,
  large: true,
  fit: false,
  custom: 0,
  initial: 0,
  dismissible: true,
  modal: true,
  modalFrom: 0,
  dim: 30,
  stepBack: true,
  stepScale: 6.5,
  stepStart: 'top',
  stepTilt: 0,
  grabber: true,
  theme: 'auto',
  tint: '',
  transparency: 14,
  blur: 20,
  radius: 28,
  rim: true,
  adapt: true,
  refraction: false,
  bar: false,
  barTitle: 'Details',
  barClose: true,
  peeks: false,
  nudge: false,
  wideLayout: 'card',
  wideFrom: 700,
  wideGestures: false,
  response: 0.34,
  damping: 1,
  rubberBand: 0.55,
  accent: '',
  css: '',
};

type Key = keyof Config;

export type Control =
  | { key: Key; label: string; type: 'check'; hint?: string; when?: (c: Config) => boolean }
  | {
      key: Key;
      label: string;
      type: 'range';
      min: number;
      max: number;
      step: number;
      unit?: string;
      when?: (c: Config) => boolean;
    }
  | { key: Key; label: string; type: 'select'; options: [string, string][]; when?: (c: Config) => boolean }
  | { key: Key; label: string; type: 'text' | 'color'; when?: (c: Config) => boolean };

export interface Group {
  title: string;
  open?: boolean;
  controls: Control[];
}

const detentCount = (c: Config) => [c.custom > 0, c.medium, c.fit, c.large].filter(Boolean).length || 1;

export const groups: Group[] = [
  {
    title: 'Place',
    open: true,
    controls: [
      {
        key: 'placement',
        label: 'Opens',
        type: 'select',
        options: [
          ['bottom', 'At the bottom'],
          ['left', 'On the left'],
          ['right', 'On the right'],
          ['center', 'In the middle'],
        ],
      },
      {
        key: 'size',
        label: 'Width',
        type: 'range',
        min: 0,
        max: 640,
        step: 10,
        unit: 'px',
        when: (c) => c.placement !== 'bottom',
      },
      { key: 'movable', label: 'Drag it to another side', type: 'check' },
      { key: 'float', label: 'Float while it’s low', type: 'check', when: (c) => c.placement === 'bottom' && !c.peeks },
    ],
  },
  {
    title: 'Heights',
    open: true,
    controls: [
      {
        key: 'content',
        label: 'Sample content',
        type: 'select',
        options: [
          ['list', 'A long list'],
          ['form', 'A form'],
          ['item', 'An item'],
          ['text', 'A short note'],
        ],
      },
      {
        key: 'flick',
        label: 'A fast swipe',
        type: 'select',
        options: [
          ['ends', 'Goes all the way'],
          ['next', 'Goes one stop'],
          ['none', 'Does nothing extra'],
        ],
      },
      {
        key: 'stops',
        label: 'Stops',
        type: 'select',
        options: [
          ['anywhere', 'Wherever it is let go'],
          ['detents', 'Only at the heights below'],
        ],
      },
      { key: 'custom', label: 'Fixed height', type: 'range', min: 0, max: 600, step: 10, unit: 'px' },
      { key: 'medium', label: 'Medium (half the screen)', type: 'check' },
      { key: 'fit', label: 'Fit the content', type: 'check' },
      { key: 'large', label: 'Large (full sheet)', type: 'check' },
      { key: 'initial', label: 'Opens at', type: 'range', min: 0, max: 3, step: 1, when: (c) => detentCount(c) > 1 },
    ],
  },
  {
    title: 'Behaviour',
    open: true,
    controls: [
      { key: 'dismissible', label: 'Swipe down to close', type: 'check' },
      { key: 'modal', label: 'Block the page behind', type: 'check' },
      {
        key: 'modalFrom',
        label: 'Block from height',
        type: 'range',
        min: 0,
        max: 3,
        step: 1,
        when: (c) => !c.modal && detentCount(c) > 1,
      },
      { key: 'dim', label: 'Dim the page', type: 'range', min: 0, max: 80, step: 5, unit: '%' },
      { key: 'stepBack', label: 'Page steps back at full height', type: 'check', when: (c) => c.modal },
      {
        key: 'stepScale',
        label: 'How far it steps back',
        type: 'range',
        min: 2,
        max: 12,
        step: 0.5,
        unit: '%',
        when: (c) => c.modal && c.stepBack,
      },
      {
        key: 'stepStart',
        label: 'It starts',
        type: 'select',
        options: [
          ['top', 'Near the top'],
          ['open', 'Right away'],
        ],
        when: (c) => c.modal && c.stepBack,
      },
      {
        key: 'stepTilt',
        label: 'Lean back',
        type: 'range',
        min: 0,
        max: 14,
        step: 1,
        unit: '°',
        when: (c) => c.modal && c.stepBack,
      },
      { key: 'grabber', label: 'Grabber', type: 'check' },
      { key: 'peeks', label: 'Swipe between items', type: 'check' },
      { key: 'nudge', label: 'Nudge the first few times', type: 'check', when: (c) => c.peeks },
    ],
  },
  {
    title: 'Bar',
    controls: [
      { key: 'bar', label: 'Show a bar', type: 'check' },
      { key: 'barTitle', label: 'Title', type: 'text', when: (c) => c.bar },
      { key: 'barClose', label: 'Close button', type: 'check', when: (c) => c.bar },
    ],
  },
  {
    title: 'Glass',
    controls: [
      {
        key: 'theme',
        label: 'Theme',
        type: 'select',
        options: [
          ['auto', 'Follow the page'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ],
      },
      { key: 'tint', label: 'Tint', type: 'color' },
      { key: 'accent', label: 'Accent', type: 'color' },
      { key: 'transparency', label: 'Transparency', type: 'range', min: 0, max: 100, step: 1, unit: '%' },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 60, step: 1, unit: 'px' },
      { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 48, step: 1, unit: 'px' },
      { key: 'rim', label: 'Lit rim', type: 'check' },
      { key: 'refraction', label: 'Bend the edge', type: 'check' },
      { key: 'adapt', label: 'Keep the text readable', type: 'check' },
    ],
  },
  {
    title: 'Wide screens',
    controls: [
      {
        key: 'wideLayout',
        label: 'Becomes',
        type: 'select',
        options: [
          ['card', 'A centred card'],
          ['panel', 'A side panel'],
        ],
      },
      { key: 'wideFrom', label: 'From a width of', type: 'range', min: 400, max: 1200, step: 20, unit: 'px' },
      { key: 'wideGestures', label: 'Keep heights and dragging', type: 'check' },
    ],
  },
  {
    title: 'Motion',
    controls: [
      { key: 'response', label: 'Spring speed', type: 'range', min: 0.15, max: 0.8, step: 0.01, unit: 's' },
      { key: 'damping', label: 'Bounce (lower is bouncier)', type: 'range', min: 0.5, max: 1, step: 0.05 },
      { key: 'rubberBand', label: 'Give past the ends', type: 'range', min: 0, max: 1, step: 0.05 },
    ],
  },
];

const STORAGE = 'lg-sheet-builder:config';

/** Only settings that differ from the defaults go in the link. */
export function encode(config: Config): string {
  const changed: Partial<Config> = {};
  for (const key of Object.keys(defaults) as Key[]) {
    if (config[key] !== defaults[key]) (changed as Record<string, unknown>)[key] = config[key];
  }
  const json = JSON.stringify(changed);
  return json === '{}' ? '' : btoa(String.fromCharCode(...new TextEncoder().encode(json)));
}

export function decode(text: string): Config {
  const config = { ...defaults };
  if (!text) return config;
  try {
    const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    for (const key of Object.keys(defaults) as Key[]) {
      // Only take values of the right type: links can come from anywhere.
      if (typeof parsed[key] === typeof defaults[key]) (config as Record<string, unknown>)[key] = parsed[key];
    }
  } catch {}
  return config;
}

export function load(): Config {
  const hash = location.hash.slice(1);
  if (hash) return decode(hash);
  try {
    return decode(localStorage.getItem(STORAGE) ?? '');
  } catch {
    return { ...defaults };
  }
}

export function save(config: Config): void {
  const text = encode(config);
  history.replaceState(null, '', text ? `#${text}` : location.pathname + location.search);
  try {
    localStorage.setItem(STORAGE, text);
  } catch {}
}
