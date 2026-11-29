# React viewer: hexagonal structure, small modules

Date: 2026-11-29. Status: accepted. Applies to `visualization/react-viewer/`.

## Context

The first React viewer was written feature by feature: one 1,109-line `engine.js` (renderer, camera, physics, colours, tags,
boxes, pointer and drawing in one closure), a 571-line `App.jsx` holding all state and markup, a 353-line `panels.jsx`, and
1,780 + 833 lines of CSS appended in layers. It worked, but any change meant reading all of it, nothing could be tested without
a browser, and the interface named three.js and `fetch` directly.

## Decision

- **Domain** (`src/domain/`): everything that is a rule rather than a pixel is a pure function (cord vocabulary, routes, sets
  parsing, scores, selection walk, keymap as key → command, camera fill and tag arithmetic).
- **Ports** (`src/application/ports.js`): `QuipuApi`, `SceneRenderer`, `ThemeStore` as documented contracts. The interface depends
  on them through `ui/services.jsx`; `main.jsx` is the composition root and the only file naming adapters.
- **Adapters**: `fetch`, `localStorage`, and the three.js scene. The scene is split into one class per concern (`Stage`,
  `FrameLoop`, `QuipuWorld`, `CameraRig`, `PointerInput`, `CordPhysics`, `DrawingSequence`, `Colorist`, `TagLayer`, `GroupBoxes`,
  `KnotMarker`) composed by a facade, `QuipuScene`, that implements the `SceneRenderer` port. Parts share state only through
  `QuipuWorld`; the render loop asks each part for `{ changed, active }`.
- **Interface**: hooks hold state and wiring (`useRecord`, `useWorld`, `useSelection`, `useSets`, `useKeyboard`...), components
  render. `ViewerPage` only connects them.
- **Styles**: split by concern in the original cascade order; `styles/index.css` documents the order.
- One comparison, two entrances: the Huánuco page and the side-by-side view were two copies of similar markup; both now compose
  `ui/comparison/` (`ComparisonGrid`, `ModelCard`, `EqualityTable`, `Controls`) and differ only in how they build the two sides.
  The side-by-side view is rendered outside the stage container, so no stacking rule of the stage can put a stage control above it.
- Code removed because the interface no longer exposes it: the breeze, the idle orbit, the "by group" colour mode, the group-box
  toggle, the pan/rotate tool switch.

## Trade-offs

- More files (84 in the viewer, 19 of them stylesheets) for much smaller ones (largest source file: 236 lines). Reading one concern is cheap; finding where a thing lives
  takes the map in the README.
- JSDoc ports instead of TypeScript: no toolchain to add; the contracts are not enforced by a compiler.
- `styles/original/` still holds unused legacy rules; deleting them needs a visual check per rule, so it was left as a labelled
  follow-up rather than done blind.

## Validation (2026-11-29)

`npm test` (14 tests: domain and the HTTP and storage adapters through fakes), `npx vite build`, and a manual pass in the in-app
browser: draw, labels, group selection, similar groups, side-by-side comparison, cord list, keyboard (cords and knots), sets,
theme, the Huánuco page; no console errors. A first run exposed an infinite render loop (a setter recreated on every render);
fixed by creating the setters once. Behaviour was compared with the pre-refactor screenshots; it was not measured on a GPU.

## Affected documents

[`visualization/react-viewer/README.md`](../../visualization/react-viewer/README.md),
[`visualization/README.md`](../../visualization/README.md).
