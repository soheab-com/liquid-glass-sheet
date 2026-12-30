![Sheets of glass rising over landscape photos](site/social.jpg)

# Liquid Glass Sheet

A bottom sheet for the web in the style of iOS, made to sit next to the [Liquid Glass navbar](https://github.com/soheab-com/liquid-glass-navbar). You give it content and it handles the glass, the heights it rests at, dragging and flicking, and the page stepping back behind it. It's plain TypeScript and CSS, so it works with any framework or none.

**[Start page](https://soheab.com/liquid-glass-sheet/)**, a **[demo app](https://soheab.com/liquid-glass-sheet/demo/)**, **[docs you can play with](https://soheab.com/liquid-glass-sheet/docs/)** and a **[builder](https://soheab.com/liquid-glass-sheet/builder/)** that writes the code for you.

## Install

It isn't on npm yet, so install it from GitHub:

```sh
npm install github:soheab-com/liquid-glass-sheet#v1.0.1
```

It has no dependencies. Load the stylesheet through your bundler (`import '@soheab-com/liquid-glass-sheet/sheet.css'`) or with a `<link>`. Importing the package during server rendering is safe; it only touches the DOM when you mount a sheet.

## Quick start

```ts
import { mountLiquidGlassSheet } from '@soheab-com/liquid-glass-sheet';
import '@soheab-com/liquid-glass-sheet/sheet.css';

const sheet = mountLiquidGlassSheet({
  label: 'Edit expense',
  content: document.querySelector('#edit-form')!,
  detents: ['medium', 'large'],
  bar: { title: 'Edit expense', close: true },
});
```

It opens at half height. Drag it up and it grows to the full sheet while the page behind steps back. Drag it down, press Escape or tap outside to close it. Focus moves into the sheet when it opens and goes back where it was when it closes.

Mark what should step back with `data-sheet-page`. Without it, the body's other children step back.

## What it can do

- **Heights.** `medium`, `large`, `fit` (as tall as its content), pixels, a percentage of the screen, or a function of the screen height. By default it stays wherever you let go, between the lowest and highest height; set `stops: 'detents'` to have it settle only on the heights you set.
- **Sides and the middle.** `placement` puts it along the left or right or in the middle on any screen, `size` sets how wide it is, and with `movable` people drag the open sheet to another side.
- **Floating.** With `float` it hangs free of the edges while it's low, and grows to them on its way up, corners included.
- **A page that goes back** as the sheet comes forward, from the top or from the first movement, straight or leaning back.
- **Readable on any glass.** Text turns dark or light by what's behind it, and the glass keeps as much tint as a busy picture needs.
- **Sheets that stay out of the way.** With `modal: false` the page stays usable behind the sheet, like a sheet in a maps app. `modalFrom` makes it modal from a given height up.
- **A bar** with a title and buttons that stays put while the content scrolls.
- **Swiping between items.** With `peeks`, the previous and next item peek out at the sides. Swipe or tap to move.
- **Sheets on sheets.** A sheet opened from a sheet sits on top and the one below steps back.
- **Wide screens.** Above 700 pixels it turns into a centred card or a side panel. Set `wide.gestures` to keep dragging there too.
- **The keyboard.** Fields stay above the on-screen keyboard.
- **Glass you can tune.** Light or dark, tint, transparency, blur, rim, refraction and corner radius, all also available as CSS custom properties.
- **Springs everywhere.** Every movement is a spring you can tune, and every drag can be interrupted. Reduce Motion skips them.

## Updating an open sheet

Use `setOptions()` to update the mounted sheet. When it is moving, a new height retargets the spring at its current speed. An option update leaves the motion promises in place. If you reopen a closing sheet, the interrupted close resolves and the sheet springs back from its current position.

The stylesheet protects structural spacing from element resets. Set `--lg-sheet-padding` for the content inset, `--lg-sheet-body-padding` for the space below the content (plus keyboard or safe-area clearance), and `--lg-sheet-bar-padding` for the bar. Set `--lg-sheet-title-size` and `--lg-sheet-title-weight` or use a scoped class to style the title. Your own classes can still style sheet content and override normal visual declarations from the layer.

## React, Vue and plain HTML

The React component and `useLiquidGlassSheet()` apply changed options to the mounted sheet and use the latest callbacks. Equal arrays and plain option objects can be passed inline. Pass new values when changing options. The hook's `container` is chosen at mount.

```tsx
import { LiquidGlassSheet } from '@soheab-com/liquid-glass-sheet/react';

<LiquidGlassSheet open={open} onClose={() => setOpen(false)} label="Filters" detents={['medium', 'large']}>
  <Filters />
</LiquidGlassSheet>
```

```vue
<LiquidGlassSheet v-model:open="open" label="Filters">
  <Filters />
</LiquidGlassSheet>
```

```html
<script type="module" src="/node_modules/@soheab-com/liquid-glass-sheet/dist/element.js"></script>
<glass-sheet label="Filters" detents="medium large" bar-title="Filters" bar-close>
  <p>Anything in here ends up in the sheet.</p>
</glass-sheet>
```

## Code map

| File | What it does |
| --- | --- |
| `src/sheet.ts` | The sheet: options, measuring heights, painting, opening and closing |
| `src/gestures.ts` | Dragging, flicks, the wheel, and handing over between scrolling and dragging |
| `src/layer.ts` | The layer sheets live in, stacking, the inert page, scroll lock and stepping back |
| `src/peeks.ts` | Peeks and swiping between items |
| `src/bar.ts`, `src/keyboard.ts`, `src/wide.ts` | The bar, the on-screen keyboard, the wide layout |
| `src/spring.ts`, `src/refraction.ts`, `src/rim.ts` | Springs, refraction and the lit rim, shared with the navbar |
| `src/react.ts`, `src/vue.ts`, `src/element.ts` | Framework bindings and the custom element |
| `src/sheet.css` | All styles, in the `liquid-glass-sheet` cascade layer |

The full list of options is in [docs/api.md](docs/api.md) and on the [docs site](https://soheab.com/liquid-glass-sheet/docs/).

## Website

`site/` has the start page, the demo, the docs and the builder. The option tables in the docs are made from `src/types.ts`. `npm run build:site` builds it into `site/dist`; `node scripts/site.mjs scratch/site` builds it somewhere else to try first. `npm run build:brand` draws the icon and the banner again from `brand/scene.js`, a small three.js scene. The photos come from Unsplash, with their photographers in `site/photos/credits.json`, and the Funnel typeface is under the OFL.

## Developing

```sh
npm install
npm run demo   # examples at http://127.0.0.1:4173/examples/
npm run check
npm test
npm run test:e2e
```

## Disclaimer

Not affiliated with or endorsed by Apple Inc. Apple and iOS are trademarks of Apple Inc. Liquid Glass is the name Apple uses for its design style. This is an independent take on the look.

## License

[MPL-2.0](LICENSE)
