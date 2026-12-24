import { type LiquidGlassSheet, mountLiquidGlassSheet, type SheetItemId } from '@soheab-com/liquid-glass-sheet';
import hljs from 'highlight.js/lib/core';
import cssLanguage from 'highlight.js/lib/languages/css';
import typescriptLanguage from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import { stay } from '../stay.js';
import * as code from './code.js';
import { type Config, type Control, defaults, groups, load, save } from './config.js';
import { cleanCss } from './custom-css.js';
import { optionsOf } from './options.js';
import { content, itemCard, itemHead, items } from './samples.js';

hljs.registerLanguage('typescript', typescriptLanguage);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', cssLanguage);

const $ = <T extends Element>(selector: string) => document.querySelector(selector) as T;
const frame = $<HTMLElement>('#frame');
const form = $<HTMLFormElement>('#controls');
const status = $<HTMLElement>('#status');
const codeBox = $<HTMLElement>('#code');

let config: Config = load();
let sheet: LiquidGlassSheet | null = null;
let shown = 0;
let tab: 'ts' | 'html' | 'css' = 'ts';
const customStyle = document.createElement('style');
document.head.append(customStyle);

// ------------------------------------------------------------------------------------------------ controls

function control(item: Control): HTMLElement {
  const id = `c-${item.key}`;
  const value = config[item.key];
  if (item.type === 'check') {
    const label = document.createElement('label');
    label.className = 'sb-check';
    label.innerHTML = `<input type="checkbox" id="${id}"> <span></span>`;
    label.querySelector('span')!.textContent = item.label;
    const input = label.querySelector('input')!;
    input.checked = Boolean(value);
    input.addEventListener('change', () => change(item.key, input.checked));
    return label;
  }
  const row = document.createElement('div');
  row.className = 'sb-field';
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = item.label;
  row.append(label);
  if (item.type === 'range') {
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', id, min: String(item.min), max: String(item.max), step: String(item.step) });
    input.value = String(value);
    const output = document.createElement('output');
    output.htmlFor.add(id);
    const show = () => {
      output.textContent = `${input.value}${item.unit ?? ''}`;
      if (item.key === 'custom' && input.value === '0') output.textContent = 'off';
      if (item.key === 'size' && input.value === '0') output.textContent = 'auto';
    };
    show();
    input.addEventListener('input', () => {
      show();
      change(item.key, Number(input.value));
    });
    row.append(input, output);
  } else if (item.type === 'select') {
    const select = document.createElement('select');
    select.id = id;
    for (const [option, text] of item.options) select.add(new Option(text, option, false, option === value));
    select.addEventListener('change', () => change(item.key, select.value));
    row.append(select);
  } else if (item.type === 'color') {
    const input = document.createElement('input');
    input.type = 'color';
    input.id = id;
    input.value = String(value || '#f6f9ff');
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'sb-mini';
    clear.textContent = 'Default';
    clear.hidden = !value;
    input.addEventListener('input', () => change(item.key, input.value));
    clear.addEventListener('click', () => change(item.key, ''));
    row.append(input, clear);
  } else {
    const input = document.createElement('input');
    input.type = 'text';
    input.id = id;
    input.value = String(value);
    input.addEventListener('input', () => change(item.key, input.value));
    row.append(input);
  }
  return row;
}

function drawControls(): void {
  const open = new Set([...form.querySelectorAll('details[open]')].map((d) => d.querySelector('summary')?.textContent));
  const focused = document.activeElement?.id;
  form.replaceChildren();
  for (const group of groups) {
    const details = document.createElement('details');
    details.open = open.size ? open.has(group.title) : Boolean(group.open);
    const summary = document.createElement('summary');
    summary.textContent = group.title;
    const body = document.createElement('div');
    body.className = 'sb-options';
    for (const item of group.controls) if (!item.when || item.when(config)) body.append(control(item));
    details.append(summary, body);
    form.append(details);
  }
  const custom = document.createElement('details');
  custom.innerHTML = `<summary>Custom CSS</summary><div class="sb-options">
    <textarea id="css" class="sb-css" rows="6" spellcheck="false" placeholder=".lg-sheet { --lg-sheet-radius: 20px; }"></textarea>
    <p class="sb-hint" id="css-hint"></p></div>`;
  custom.open = open.has('Custom CSS');
  form.append(custom);
  const area = custom.querySelector('textarea')!;
  area.value = config.css;
  area.addEventListener('input', () => change('css', area.value));
  if (focused) document.getElementById(focused)?.focus();
}

function change<K extends keyof Config>(key: K, value: Config[K]): void {
  const before = JSON.stringify(controlsShown());
  config = { ...config, [key]: value };
  save(config);
  // Redraw the panel only when a control appears or disappears, so a dragged slider keeps its grip.
  if (JSON.stringify(controlsShown()) !== before || key === 'tint' || key === 'accent') drawControls();
  scheduleRebuild();
}

const controlsShown = () =>
  groups.flatMap((g) => g.controls.filter((c) => !c.when || c.when(config)).map((c) => c.key));

// ------------------------------------------------------------------------------------------------ preview

let pending = 0;
function scheduleRebuild(): void {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(rebuild);
}

function rebuild(): void {
  const wasOpen = sheet?.isOpen ?? true;
  const detent = sheet?.detent ?? undefined;
  sheet?.destroy();
  const cleaned = cleanCss(config.css, '.lg-sheet');
  customStyle.textContent = cleaned.css;
  const hint = document.getElementById('css-hint');
  if (hint)
    hint.textContent = cleaned.removed
      ? `${cleaned.removed} rule${cleaned.removed > 1 ? 's were' : ' was'} left out: links, imports and escapes aren't allowed.`
      : '';
  const options = optionsOf(config);
  sheet = mountLiquidGlassSheet({
    ...options,
    container: frame,
    lockScroll: false,
    stepBack:
      options.stepBack === false
        ? false
        : {
            ...(typeof options.stepBack === 'object' ? options.stepBack : {}),
            targets: () => [frame.querySelector<HTMLElement>('.sb-page')!],
          },
    content: () => content(config.peeks ? 'item' : config.content, shown),
    ...(config.peeks
      ? {
          peeks: {
            nudge: config.nudge ? { key: 'builder', times: Number.POSITIVE_INFINITY } : false,
            preview: (id: SheetItemId) => itemCard(Number(id)),
            source: {
              current: () => shown,
              neighbour: (side: 1 | -1) => (items[shown + side] ? shown + side : undefined),
              head: (id: SheetItemId) => itemHead(Number(id)),
              go: (id: SheetItemId) => {
                shown = Number(id);
                sheet?.update();
              },
            },
          },
        }
      : {}),
    open: false,
  });
  if (wasOpen) void sheet.open(detent !== undefined && detent < (options.detents?.length ?? 2) ? detent : undefined);
  drawCode();
}

$<HTMLButtonElement>('#open').addEventListener('click', () => void sheet?.open());

// ------------------------------------------------------------------------------------------------ code

function codeText(): { text: string; language: string } {
  if (tab === 'html') return { text: code.html(config), language: 'xml' };
  if (tab === 'css') return { text: code.css(config, cleanCss(config.css, '.lg-sheet').css), language: 'css' };
  return { text: code.typescript(config), language: 'typescript' };
}

function drawCode(): void {
  const { text, language } = codeText();
  codeBox.innerHTML = hljs.highlight(text, { language }).value;
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
  button.addEventListener('click', () => {
    tab = button.dataset.tab as typeof tab;
    for (const other of document.querySelectorAll('[data-tab]'))
      other.setAttribute('aria-selected', String(other === button));
    drawCode();
  });
}

async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = done;
  } catch {
    status.textContent = "Couldn't copy. Select the text and copy it by hand.";
  }
  setTimeout(() => (status.textContent = ''), 2500);
}

$<HTMLButtonElement>('#copy').addEventListener('click', () => void copy(codeText().text, 'Code copied'));
$<HTMLButtonElement>('#share').addEventListener('click', () => void copy(location.href, 'Link copied'));
$<HTMLButtonElement>('#reset').addEventListener('click', () => {
  config = { ...defaults };
  save(config);
  drawControls();
  rebuild();
});

/** The device is drawn at its real size and made smaller when there isn't room for it. */
const stage = $<HTMLElement>('.sb-stage');
function fitDevice(): void {
  const room = stage.clientWidth - 24;
  const scale = Math.min(1, room / frame.offsetWidth);
  frame.style.scale = String(scale);
  stage.style.height = `${frame.offsetHeight * scale + 36}px`;
}
new ResizeObserver(fitDevice).observe(stage);
new ResizeObserver(fitDevice).observe(frame);

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-device]')) {
  button.addEventListener('click', () => {
    frame.dataset.device = button.dataset.device!;
    for (const other of document.querySelectorAll('[data-device]'))
      other.setAttribute('aria-pressed', String(other === button));
  });
}

addEventListener('hashchange', () => {
  config = load();
  drawControls();
  rebuild();
});

drawControls();
rebuild();
stay('builder', '#controls > details', '[data-tab], [data-device]');
