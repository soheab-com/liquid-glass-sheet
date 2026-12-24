// Mounts the React and Vue wrappers and the custom element, and exposes controls for the e2e tests.
import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, ref } from 'vue';
import { GlassSheetElement } from '../src/element.js';
import { mountLiquidGlassSheet } from '../src/index.js';
import { LiquidGlassSheet as ReactSheet } from '../src/react.js';
import { LiquidGlassSheet as VueSheet } from '../src/vue.js';

let setReactOpen: (open: boolean) => void = () => {};
function ReactDemo() {
  const [open, setOpen] = useState(false);
  setReactOpen = setOpen;
  return createElement(
    ReactSheet,
    { open, label: 'React sheet', detents: ['fit'], onClose: () => setOpen(false) },
    createElement('p', null, 'From React'),
  );
}
const reactRoot = createRoot(document.getElementById('react')!);
reactRoot.render(createElement(ReactDemo));

const vueOpen = ref(false);
const vueApp = createApp({
  render: () =>
    h(VueSheet, { open: vueOpen.value, label: 'Vue sheet', 'onUpdate:open': (v: boolean) => (vueOpen.value = v) }, () =>
      h('p', 'From Vue'),
    ),
});
vueApp.mount('#vue');

// Using the class keeps the bundler from dropping the module that defines <glass-sheet>.
if (!customElements.get('glass-sheet')) customElements.define('glass-sheet', GlassSheetElement);

Object.assign(window, {
  fixture: {
    mountLiquidGlassSheet,
    openReact: (open: boolean) => setReactOpen(open),
    unmountReact: () => reactRoot.unmount(),
    openVue: (open: boolean) => (vueOpen.value = open),
    unmountVue: () => vueApp.unmount(),
  },
});
