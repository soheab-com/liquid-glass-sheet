// Mounts the React and Vue wrappers and the custom element, and exposes controls for the e2e tests.
import { createElement, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, ref } from 'vue';
import { GlassSheetElement } from '../src/element.js';
import { mountLiquidGlassSheet } from '../src/index.js';
import { LiquidGlassSheet as ReactSheet } from '../src/react.js';
import type { LiquidGlassSheet as Sheet } from '../src/types.js';
import { LiquidGlassSheet as VueSheet } from '../src/vue.js';

let setReactOpen: (open: boolean) => void = () => {};
let changeReactOptions = () => {};
let reactOptionsUpdates = 0;
const reactPlacements: string[] = [];
function ReactDemo() {
  const [open, setOpen] = useState(false);
  const [render, setRender] = useState(0);
  const changed = render > 0;
  const sheetRef = useRef<Sheet | null>(null);
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const setOptions = sheet.setOptions.bind(sheet);
    sheet.setOptions = (options) => {
      reactOptionsUpdates++;
      setOptions(options);
    };
  }, [open]);
  setReactOpen = setOpen;
  changeReactOptions = () => setRender((value) => value + 1);
  return createElement(
    ReactSheet,
    {
      open,
      sheetRef,
      label: changed ? 'Updated sheet' : 'React sheet',
      detents: ['fit'],
      bar: { title: changed ? 'New title' : 'Old title' },
      glass: { theme: changed ? 'dark' : 'light' },
      onClose: () => setOpen(false),
      onPlacement: () => reactPlacements.push(changed ? 'latest' : 'initial'),
    },
    createElement('button', { onClick: () => void sheetRef.current?.moveTo('left') }, 'From React'),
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
    changeReactOptions: () => changeReactOptions(),
    reactOptionsUpdates: () => reactOptionsUpdates,
    reactPlacements,
    unmountReact: () => reactRoot.unmount(),
    openVue: (open: boolean) => (vueOpen.value = open),
    unmountVue: () => vueApp.unmount(),
  },
});
