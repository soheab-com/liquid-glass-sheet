// The sheet bar: a title between leading and trailing controls. It stays put while the content scrolls and works as a
// drag handle.

import type { SheetBarOptions } from './types.js';

export function createBar(options: SheetBarOptions, close: () => void): HTMLElement {
  const bar = document.createElement('header');
  bar.className = 'lg-sheet__bar';
  const leading = document.createElement('div');
  leading.className = 'lg-sheet__bar-leading';
  leading.append(...(options.leading ?? []));
  const title = document.createElement('h2');
  title.className = 'lg-sheet__title';
  title.textContent = options.title ?? '';
  const trailing = document.createElement('div');
  trailing.className = 'lg-sheet__bar-trailing';
  trailing.append(...(options.trailing ?? []));
  if (options.close) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lg-sheet__close';
    button.setAttribute('aria-label', typeof options.close === 'string' ? options.close : 'Close');
    button.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>';
    button.addEventListener('click', close);
    trailing.append(button);
  }
  bar.append(leading, title, trailing);
  return bar;
}
