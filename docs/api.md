# API

## `mountLiquidGlassSheet(options): LiquidGlassSheet`

Creates a sheet and opens it, unless `open: false`.

### Options

| Option | Default | What it does |
| --- | --- | --- |
| `label` | required | Accessible name of the sheet |
| `content` | required | An element, a string, or a function returning an element. The function runs again on `update()`; when it returns the element already shown, that element stays |
| `placement` | `'bottom'` | Where it sits, on every screen size: `'bottom'`, `'left'`, `'right'` or `'center'` |
| `size` | 400px, 540px | Width along a side or in the middle, any CSS length |
| `movable` | `false` | Drag the open sheet to another place: `true`, or a list of places. The grabber does it too, with a tap or the arrow keys |
| `detents` | `['medium', 'large']` | Heights it rests at, smallest first: `medium`, `large`, `fit`, pixels, `'40%'` or `(viewportHeight) => px` |
| `stops` | `'anywhere'` | Where it rests after a drag: `'anywhere'` between the lowest and highest detent (close to a detent it settles on it), or only at the `'detents'`. A quick flick (fast, or a short swipe of under 350 ms) always goes all the way: up to the tallest detent, down to closed (or the lowest detent when it can't be closed) |
| `flick` | `'ends'` | What a quick flick does: all the way up or closed (`'ends'`), one detent at a time (`'next'`), or nothing extra (`'none'`) |
| `float` | `false` | Float free of the edges while it's low and grow to them on the way up: `true`, or `{ gap: 10, radius }` |
| `initial` | `0` | Index of the detent it opens at |
| `dismissible` | `true` | Swiping down, Escape and the backdrop close it |
| `modal` | `true` | Dims and blocks the page and keeps focus inside |
| `modalFrom` | none | For a non-modal sheet: the detent index from which it becomes modal |
| `backdrop` | `{ dim: 0.3 }` | `dim`, `color`, `closeOnTap` |
| `stepBack` | on when modal | `false`, or `{ start: 'top', targets, scale: 0.065, offset: 12, radius: 12, dim: 0, tilt: 0 }`. With `start: 'open'` the page goes back from the first movement, on every side |
| `grabber` | `true` | `false`, or `{ cycles, expandLabel, collapseLabel }` |
| `glass` | | `theme`, `background`, `transparency` (0 to 100, default 14), `blur` (20), `rim`, `refraction`, `refractionText`, `radius` (28px), `adapt` (keeps text readable on clear glass), `colors` |
| `bar` | none | `{ title, leading, trailing, close }` |
| `peeks` | none | `{ source, gap: 8, swipe: true, preview, nudge }`. With `preview`, the neighbours are whole sheets laid out like this one, so a swipe moves the cards and nothing inside them |
| `wide` | `{ from: 700, layout: 'card' }` | `from` (or `false`), `layout`, `side`, `width`, `gestures` |
| `springs` | | `open`, `detent`, `close`, `move`, each `{ response, dampingRatio }` |
| `rubberBand` | `0.55` | How far it gives past an end; `0` stops it dead |
| `keyboard` | `true` | Keep fields above the on-screen keyboard |
| `lockScroll` | `true` | Stop the page scrolling while a modal sheet is open |
| `container` | `document.body` | Where the sheet's layer goes |
| `handle` | | A selector for more parts of the content it can be dragged by, like your own header |
| `className` | | Extra classes on the sheet |
| `open` | `true` | Open as soon as it's mounted. `'instant'` skips the motion, for a sheet that was open before a reload |
| `onOpen`, `onClose`, `onDetent`, `onPlacement`, `onPaint` | | Callbacks |

### Instance

| Member | What it does |
| --- | --- |
| `element` | The sheet element (`role="dialog"`) |
| `detent` | Index of the detent it rests at or is moving to |
| `isOpen`, `wide` | Whether it's open, and whether the wide layout shows |
| `open(detent?)` | Opens it; resolves when it has settled |
| `close()` | Closes it; resolves when it has gone |
| `setDetent(index)`, `expand()` | Moves to a detent, or the tallest one, and resolves when it settles |
| `placement` | Where it sits now |
| `moveTo(placement)` | Moves it to another place, also while it's open; resolves when it has settled |
| `update()` | Runs the content function again and measures |
| `setOptions(options)` | Changes options while mounted. A moving spring keeps its speed if its target changes. |
| `destroy()` | Removes it at once and puts the page back |

### Events

The sheet element fires `lg-sheet:open`, `lg-sheet:close`, `lg-sheet:detent` (with `detail.index`) and `lg-sheet:placement` (with `detail.placement`). They bubble.

### A bent edge

`glass.refraction: 'rim'` bends what's behind the sheet along its edge only, in every browser. The page is painted once onto a canvas while the sheet is open, and again when it scrolls or changes size, so dragging stays light. Pictures and colours bend; text only with `refractionText: true`, since letters come out mirrored right at the edge. It shows on sheets right above the page that reach the edges, not on floating ones or on a sheet over another sheet, and not when reduced transparency is asked for.

`'frosted'` and `'lens'` are for one even piece of blurry glass, without a sharp edge. With `'frosted'` the edge bends and is as blurry as the rest. With `'lens'` the bend goes on through the whole sheet, like one thick piece of glass. Text always bends along, since it can't be read in the blur. They need to read the pixels of the page, so with a picture from another site that doesn't allow that (CORS) the glass is only frosted.

`bendEdge(element, { style?, blur?, depth?, text?, whole? })` gives the same edge to a panel of your own, one that is on top of the page and has a position. Call `hide()` while it or what's behind it moves, `refresh()` once that stands still, and `destroy()` at the end. `style` is `'rim'`, `'frosted'` or `'lens'`, `blur` is how blurry the last two are (20), and `depth` how many pixels in from its edges the lens bends. Set `--lg-sheet-bend-tint` on the panel to its own background.

## CSS custom properties

Set these on `.lg-sheet` or any ancestor: `--lg-sheet-background`, `--lg-sheet-transparency`, `--lg-sheet-blur`, `--lg-sheet-saturation` (1.7), `--lg-sheet-radius`, `--lg-sheet-text`, `--lg-sheet-accent`, `--lg-sheet-rim`, `--lg-sheet-highlight`, `--lg-sheet-shadow`, `--lg-sheet-grabber`, `--lg-sheet-grabber-width`, `--lg-sheet-light-angle`, `--lg-sheet-padding`, `--lg-sheet-max-width`, `--lg-sheet-top-gap`, `--lg-sheet-width`, `--lg-sheet-z-index`, `--lg-sheet-backdrop-color`, `--lg-sheet-clear` (read it: how clear the glass is meant to be, 0 to 1).

## Data attributes

- `data-sheet-page`: what steps back behind the sheet.
- `data-sheet-refract`: what the glass bends in Safari and Firefox when `glass.refraction` is on.
- `data-sheet-no-drag`: inside the sheet, a part that never starts a drag.

## Page styles that reach the sheet

The sheet's normal layered styles can be overridden by unlayered page rules. Structural spacing is protected against element resets and can be customized with the sheet's spacing variables. A page-wide `:focus-visible` ring is the usual one: the sheet takes focus when it opens. Turn it off for the sheet and let its own corners come back with:

```css
.lg-sheet:focus-visible { outline: none; border-radius: revert-layer; }
```
