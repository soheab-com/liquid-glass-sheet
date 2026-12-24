# Liquid Glass Sheet

Use the [README code map](README.md#code-map) to find the implementation and the [API index](docs/api.md) for the integration contract.

## Behaviour to preserve

- While the sheet moves, only `transform` and `opacity` change. Movement goes through springs, never timed CSS transitions.
- Content passed as the same element must survive `update()` with its focus, typed text and scroll.
- Check pointer, touch, wheel and keyboard paths when changing interactions; check reduced motion and reduced transparency for visual changes.
- Anything added in the constructor or `open()` (listeners, observers, DOM, inert, scroll lock, step-back styles) has to be undone by `close()` and `destroy()`.

## Verify changes

`npm run check`, `npm test`, `npm run test:e2e` and `npm run build`. `npm run demo` serves the examples.

## Commits and releases

- One change per commit, with a one-line message and no body.
- A release is its own commit that bumps the version and adds the changelog entry. Tag that commit.
