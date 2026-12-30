# Changelog

All notable changes to this package are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.1] - 2026-12-30

### Fixed

- Retarget a moving sheet when its options change without losing its speed or leaving motion promises pending.
- Apply changed React options without remounting and use the latest `onPlacement` callback.
- Preserve sheet spacing and title typography under a plain element reset.

## [1.0.0] - 2026-12-25

### Added

- The sheet: medium, large, fit and custom heights, stopping anywhere in between or only at those heights, the rubber band, a grabber and the page stepping back.
- Sheets along the left or right side or in the middle, on any screen size, with a width of your own.
- Dragging an open sheet to another side, with an outline of where it lands, a grabber that also works with a tap or the arrow keys, and `moveTo()`.
- Floating while it's low, growing to the edges with its corners on the way up.
- As many stops as you like, with a flick that goes all the way or one stop at a time.
- A page behind that goes back from the first movement, and can lean back in depth.
- `glass.refraction: 'rim'`: an edge that bends the page behind it, in Safari and Firefox too, with its text if you turn on `glass.refractionText`.
- `glass.refraction: 'frosted'` and `'lens'`: blurry glass that bends, at the edge or through the whole sheet.
- `bendEdge()`: the same edge for a panel of your own.
- Text and tint that follow what's behind clear glass, so it stays readable.
- Sheets that leave the page usable, and turn modal from a chosen height.
- A bar that stays put while the content scrolls.
- Peeks and swiping between items, with an optional first-use nudge.
- `open: 'instant'`, for putting back a sheet that was open before a reload.
- Sheets on sheets.
- A centred card or side panel on wide screens, with dragging there as an option.
- Fields kept above the on-screen keyboard.
- Glass settings and CSS custom properties for every part of the look.
- React and Vue components and a `<glass-sheet>` custom element.

[1.0.1]: https://github.com/soheab-com/liquid-glass-sheet/releases/tag/v1.0.1
[1.0.0]: https://github.com/soheab-com/liquid-glass-sheet/releases/tag/v1.0.0
