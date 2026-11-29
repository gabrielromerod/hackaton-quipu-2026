# React viewer

React + Vite port of the 3D quipu catalog page that `visualization/serve_3d.py` renders. It reads the same records and models
through the local Python server and reuses the original playback helper (`quipu_renderer/web/timeline.js`). Status checked
2026-11-29 in the in-app browser (see [Checked](#checked)).

## Run

```sh
# Terminal 1, from the repository root
python -B -X utf8 visualization/serve_3d.py --port 8766

# Terminal 2, from the repository root
npm --prefix visualization/react-viewer ci
npm --prefix visualization/react-viewer run dev -- --host 127.0.0.1 --strictPort
```

Open the [jury example QU0124 / KH0127](http://127.0.0.1:5173/#/QU0124_KH0127) or the
[Huánuco comparison](http://127.0.0.1:5173/#/huanuco). Windows PowerShell users can run the same commands with
`npm.cmd`. Run the viewer tests from the root:

```sh
npm --prefix visualization/react-viewer test
```

`QUIPU_BACKEND` overrides the server address. Routes: `#/<QU>_<KH>`, `#/<QU>_<KH>/group-<id>`, `#/huanuco`.
Data: `GET /api/<QU>_<KH>.json` (the object the original page embeds as `QUIPU`), `GET /api/catalog.json`,
`GET /api/huanuco.json`. Huánuco comparison and group matches use the committed
`dataset/processed/group-patterns.json` export. Its generator is pending. Serve the full-corpus demo locally until
the organizers confirm public distribution. See the [submission review](../../presentation/README.md#submission-review).

With both servers running, set `CHROME_BIN` to the Chrome or Chromium executable and run `npm --prefix visualization/react-viewer run test:browser`
with Node 24. The test checks KH0127 group selection, side-by-side 3D comparison, the transition to Huánuco with a group
selected, and the Huánuco carousel.

## Deploy on Render

The root [Dockerfile](../../Dockerfile) builds React with Node 22. Caddy serves the compiled app and proxies the viewer
routes to the Python 3.12 server on loopback. The SQLite database and reports live outside the HTTP document root.
The public API and models expose the individual records displayed by the viewer. Confirm organizer authorization
before making that data public. See the [submission review](../../presentation/README.md#submission-review).

In [Render](https://render.com/docs/docker#building-from-a-dockerfile), select **New → Web Service**, connect
the GitHub repository, and choose the branch with the Dockerfile. Select **Docker**, leave the root directory blank,
and set **Dockerfile Path** to `./Dockerfile`. Keep the default Docker command and set the health check path to
`/api/catalog.json`. Caddy listens on Render's `PORT`.

After deployment, open `/#/QU0124_KH0127` and `/#/huanuco` on the assigned URL. Check that
`/api/QU0124_KH0127.json` returns JSON and `/dataset/raw/open-quipu/large/quipus.sqlite` returns HTTP 404.

## Architecture

Hexagonal: the domain and the interface depend on **ports** (contracts); adapters implement them; `src/main.jsx` is the only
place that names concrete adapters. Every source file is under 250 lines and has one job (see the [decision](../../docs/decisions/2026-11-29-react-viewer-architecture.md)).

| Layer       | Folder                         | Knows about              | Contents                                                                                                     |
| ----------- | ------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Domain      | `src/domain/`                  | nothing (pure functions) | cord vocabulary, routes, similarity sets, scores, selection walk, keymap, camera and tag arithmetic, palette |
| Ports       | `src/application/ports.js`     | —                        | `QuipuApi`, `SceneRenderer`, `ThemeStore` as JSDoc contracts                                                 |
| Adapters    | `src/adapters/http`, `storage` | ports                    | `QuipuApi` over `fetch`; `ThemeStore` in `localStorage`                                                      |
| Adapter: 3D | `src/adapters/three/`          | three.js, domain         | one class per concern, composed by `QuipuScene` (below)                                                      |
| Interface   | `src/ui/`                      | ports, domain            | hooks (state and wiring) and small components (markup); `services.jsx` hands ports to components             |
| Styles      | `src/styles/`                  | —                        | one concern per file; `index.css` fixes the cascade order                                                    |

The 3D adapter: `QuipuScene` (facade implementing `SceneRenderer`) composes `Stage` (renderer, camera, light, wall),
`FrameLoop` (render loop that sleeps), `QuipuWorld` (the loaded model and its indexes), `CameraRig` (framing, flights, zoom),
`PointerInput` (click, grab, hover, wheel), `CordPhysics` (spring cords, wave), `DrawingSequence` (the cord-by-cord drawing),
`Colorist` (colour modes, sets, focus), `TagLayer` (cord tags), `GroupBoxes`, `KnotMarker`; `modelPrep.js` and `ropeTexture.js`
are plain functions that prepare a loaded model.

Where to change things: how a value reads → `domain/cords.js`; a rule about keys, selection or sets → `domain/`; how the
camera frames → `domain/framing.js` (numbers) and `adapters/three/cameraRig.js`; a new data source → implement `QuipuApi`;
a new panel → `ui/panels/` and one line in `ui/viewer/Drawer.jsx`; a new 3D feature → a new class in `adapters/three/`
registered in `QuipuScene`, plus its command in `application/ports.js`.

## What it does

The quipu fills the screen; toolbar, groups, transport and a data drawer (Record, Similar, Cords, Sets) float over it. Black
and white chrome with one button family; the only hues are the recorded cord colours and the group and set colours, which are
data. 3D: soft shadows on a wall, a plied-rope texture on every cord, cords that swing as damped springs (drag a cord, "Wave"),
a drawing sequence (each cord grows from its tie, then its knots), cord tags thinned to every Nth cord so they never overlap, a
shaded box behind the selected group, a ball around the selected knot, hover labels. Camera: one rule fits the whole quipu to
the free area for every size (it starts at the toolbar's lower edge, never under it, and long cords may hang off the bottom; this lets a quipu be about 1.5 times larger), selecting flies to the
selection, an opening shot sweeps in. Data: colour modes (recorded, vivid, inferred, similarity sets), focus, similar quipus
with five metrics and "Compare side by side", cord/knot/group/primary records, the cord list, the sets editor, the Huánuco
comparison (`#/huanuco`: tall frames so the rope reads, a large equalities table between the two groups, and in the corner of each
frame a miniature of the whole quipu that group belongs to, with the group shaded; a very wide quipu gets a wide miniature).
In both comparisons each card is one big frame with the compared part (the group's own cords) filling it and the whole quipu as a small window at the bottom left, with
the group shaded and named. Both comparisons (the Huánuco page and "Compare side by side" from a similar group) are the same component, `ui/comparison/`:
model, a large equalities table, model, a whole-quipu miniature in each frame, the closest matches as a strip. A row with a missing
value is never called equal (`domain/similarity.js`).
Keyboard: `Space`, `← →`, `↑ ↓`, `[ ]`, `Home`/`End`, `L`, `D`, `Esc` (also listed in the drawer).

## Checked

Behaviour was checked by hand in the in-app browser (QU0004_KH0005, QU0442_KH0457, QU0399_KH0001, QU0333_KH0349 and the
Huánuco page): load and drawing, group selection, the side-by-side comparison, cord list, keyboard, knots, sets, theme, the
Huánuco page; no console errors. Frame rate was not measured on a real GPU. `npm test` runs 14 tests of the domain and the
adapters that need no browser; the 3D classes and the components have no automated tests.

## Not done

The camera does not follow the cord being drawn. `src/styles/original/` is the original page's stylesheet, split by its own
sections: it still holds rules this viewer no longer uses (delete them with the page open, one file at a time).
