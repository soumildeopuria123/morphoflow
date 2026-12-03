# MorphoFlow

The offline-first 2D/3D diagram studio (it calls itself **PrismFlow 3D** in the app):
draw a flowchart in flat 2D or isometric 3D, and every node, link and label stays
in your browser.

## What it does

- **Two views of one diagram** — a 2D schematic and a 3D scene built from
  procedural geometry, side by side.
- **Text and code in, diagram out** — paste a description or a snippet and the
  local parser turns it into nodes and links.
- **Full client-side editing** — node types, labels, connections, arrow labels,
  layouts (dagre), undo and autosave.
- **Export anywhere** — SVG, PNG, JSON, PDF (jsPDF), GLTF and OBJ, all on the
  device.
- **Local accounts** — PBKDF2-hashed passwords and a session per account, with a
  separate autosave slot for each user.
- **Optional local AI** — an on-device model (WebGPU, `@mlc-ai/web-llm`) can
  draft a flowchart from a prompt; nothing is sent to a server.
- **Optional live collaboration** — a Yjs + WebRTC room (`?room=` in the URL),
  peer to peer.

## Run it

```sh
bun install
bun run dev       # http://127.0.0.1:5173
bun run build     # static build in dist/
```

## Where things live

| What | Where |
| --- | --- |
| App shell, reducer, editor, panels | `src/App.jsx` |
| Sign in / sign up | `src/AuthScreen.jsx`, `src/lib/auth.js` |
| Diagram model and layout | `src/lib/model.js`, `src/lib/layout.js` |
| Text and code parsing | `src/lib/parser.js`, `src/lib/codeToFlow.js` |
| 2D schematic and 3D scene | `src/two/Schematic2D.jsx`, `src/three/Scene3D.jsx` |
| 3D geometry and cameras | `src/three/geometry.js`, `src/lib/sceneMap.js` |
| Exporters | `src/lib/exporters.js` |
| Autosave and per-user storage | `src/lib/persistence.js` |

## Publish

Built with a relative asset base, so `dist/` can be served from any subpath.
`bun run build`, then copy `dist/` onto a static host — GitHub Pages serves the
`gh-pages` branch of this repository at
`soumildeopuria123.github.io/morphoflow/`.
