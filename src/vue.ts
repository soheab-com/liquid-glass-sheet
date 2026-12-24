// Vue binding: the `LiquidGlassSheet` component and the `useLiquidGlassSheet` composable. Vue is a peer dependency;
// the core doesn't need it.
import {
  type Component,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  type PropType,
  type ShallowRef,
  shallowRef,
  Teleport,
  watch,
} from 'vue';
import { mountLiquidGlassSheet } from './index.js';
import type { LiquidGlassSheetOptions, LiquidGlassSheet as Sheet } from './types.js';

type SheetOptions = Omit<LiquidGlassSheetOptions, 'content' | 'open' | 'container'>;

/**
 * Creates a closed sheet whose content is `host` when the component mounts, and destroys it before unmount. Teleport
 * into `host`, then call `sheet.value.open()`.
 */
export function useLiquidGlassSheet(options: () => SheetOptions): {
  host: ShallowRef<HTMLElement | undefined>;
  sheet: ShallowRef<Sheet | undefined>;
} {
  const host = shallowRef<HTMLElement>();
  const sheet = shallowRef<Sheet>();
  onMounted(() => {
    const element = document.createElement('div');
    element.className = 'lg-sheet__vue-root';
    const read = options();
    sheet.value = mountLiquidGlassSheet({
      ...read,
      onOpen: (s) => options().onOpen?.(s),
      onClose: (s) => options().onClose?.(s),
      onDetent: (index, s) => options().onDetent?.(index, s),
      onPaint: (state) => options().onPaint?.(state),
      content: element,
      open: false,
    });
    host.value = element;
  });
  onBeforeUnmount(() => {
    sheet.value?.destroy();
    sheet.value = undefined;
    host.value = undefined;
  });
  return { host, sheet };
}

/**
 * `<LiquidGlassSheet v-model:open="shown" label="…" :options="{ detents: ['medium', 'large'] }">…</LiquidGlassSheet>`.
 * Options are read when it mounts; callbacks use the current ones. Closing by a swipe, Escape or the backdrop sets
 * `open` to false. The `sheet` it exposes has `setDetent`, `expand` and `setOptions`.
 */
export const LiquidGlassSheet = defineComponent({
  name: 'LiquidGlassSheet',
  props: {
    open: { type: Boolean, default: false },
    label: { type: String, required: true },
    options: { type: Object as PropType<Omit<SheetOptions, 'label'>>, default: () => ({}) },
  },
  emits: ['update:open', 'detent'],
  setup(props, { slots, emit, expose }) {
    const { host, sheet } = useLiquidGlassSheet(() => ({
      ...props.options,
      label: props.label,
      onClose: (s) => {
        props.options.onClose?.(s);
        emit('update:open', false);
      },
      onDetent: (index, s) => {
        props.options.onDetent?.(index, s);
        emit('detent', index);
      },
    }));
    expose({ sheet });
    const sync = () => {
      if (!sheet.value) return;
      if (props.open && !sheet.value.isOpen) void sheet.value.open();
      else if (!props.open && sheet.value.isOpen) void sheet.value.close();
    };
    onMounted(sync);
    watch(() => props.open, sync);
    onUpdated(() => {
      if (sheet.value?.isOpen) sheet.value.update();
    });
    return () => (host.value ? h(Teleport as unknown as Component, { to: host.value }, () => slots.default?.()) : null);
  },
});
