import { NODE_H, NODE_TYPES, NODE_W } from './model.js';
import { docBounds as bounds2d } from './layout.js';
import { linkPath } from './geometry2d.js';
import { iconMarkup } from './svgIcon.js';

/* ------------------------------- helpers ------------------------------- */

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function slugify(s) {
  return (
    String(s || 'diagram')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'diagram'
  );
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function saveProject(doc) {
  downloadBlob(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
    `${slugify(doc.title)}.prism.json`,
  );
}

export async function readProjectFile(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.links)) {
    throw new Error('Not a PrismFlow project file.');
  }
  return data;
}

/* --------------------------------- SVG --------------------------------- */

export function buildSvg(doc, opts = {}) {
  const b = bounds2d(doc, 80);
  const header = opts.header === false ? 0 : 76;
  const width = Math.round(b.w);
  const height = Math.round(b.h + header);
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const colors = new Set(doc.nodes.map((n) => n.color));
  const bg = opts.background || '#0b0e14';

  const markers = [...colors]
    .map(
      (c, i) =>
        `<marker id="arw${i}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${c}"/></marker>`,
    )
    .join('');

  const dots = [];
  for (let x = b.x; x < b.x + b.w; x += 28) {
    for (let y = b.y + header; y < b.y + b.h + header; y += 28) {
      dots.push(`M ${x} ${y}h.6`);
    }
  }

  const links = doc.links
    .map((l) => {
      const a = byId.get(l.from);
      const c = byId.get(l.to);
      if (!a || !c) return '';
      const p = linkPath(a, c);
      if (!p) return '';
      const idx = [...colors].indexOf(a.color);
      const label = l.label
        ? `<g><rect x="${p.mid.x - (l.label.length * 3.4 + 8)}" y="${p.mid.y - 11}" width="${
            l.label.length * 6.8 + 16
          }" height="20" rx="6" fill="${bg}" stroke="#263143"/><text x="${p.mid.x}" y="${
            p.mid.y + 3.5
          }" text-anchor="middle" font-family="Inter, Segoe UI, sans-serif" font-size="10.5" fill="#9fb0c9">${esc(
            l.label,
          )}</text></g>`
        : '';
      return `<g opacity="0.8"><path d="${p.d}" fill="none" stroke="${a.color}" stroke-width="1.7" marker-end="url(#arw${idx})"/>${label}</g>`;
    })
    .join('');

  const nodes = doc.nodes
    .map((n) => {
      const type = NODE_TYPES[n.type] || NODE_TYPES.node;
      const label = n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label;
      return `<g transform="translate(${n.x} ${n.y})">
        <rect width="${NODE_W}" height="${NODE_H}" rx="14" fill="#121a26" stroke="${n.color}" stroke-opacity="0.42"/>
        <rect width="4" height="${NODE_H}" rx="2" fill="${n.color}"/>
        <circle cx="34" cy="${NODE_H / 2}" r="16" fill="${n.color}" fill-opacity="0.13"/>
        ${iconMarkup(n.type, 22, NODE_H / 2 - 12, 24, n.color)}
        <text x="60" y="${NODE_H / 2 - 2}" font-family="Inter, Segoe UI, sans-serif" font-size="13.5" font-weight="600" fill="#eaf0fb">${esc(
          label,
        )}</text>
        <text x="60" y="${NODE_H / 2 + 15}" font-family="Inter, Segoe UI, sans-serif" font-size="8.5" letter-spacing="1.1" fill="#7286a0">${esc(
          type.label.toUpperCase(),
        )}</text>
      </g>`;
    })
    .join('');

  const title = opts.header === false
    ? ''
    : `<text x="26" y="34" font-family="Inter, Segoe UI, sans-serif" font-size="17" font-weight="700" fill="#f2f6ff">${esc(
        doc.title,
      )}</text>
      <text x="26" y="54" font-family="Inter, Segoe UI, sans-serif" font-size="10" fill="#6f819b">${doc.nodes.length} nodes · ${
        doc.links.length
      } connections · rendered offline with PrismFlow 3D</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${b.x} ${
    b.y - header
  } ${b.w} ${b.h + header}">
    <defs>
      ${markers}
      <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="0.9" fill="#233044"/>
      </pattern>
    </defs>
    <rect x="${b.x}" y="${b.y - header}" width="${b.w}" height="${b.h + header}" fill="${bg}"/>
    <rect x="${b.x}" y="${b.y - header}" width="${b.w}" height="${b.h + header}" fill="url(#dots)" opacity="0.55"/>
    ${title}
    ${links}
    ${nodes}
  </svg>`;
}

export function downloadSVG(doc) {
  const svg = buildSvg(doc);
  downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${slugify(doc.title)}.svg`);
  return svg;
}

export async function svgToPngBlob(svg, scale = 2) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Could not rasterize the SVG.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadPNG(doc, scale = 2) {
  const svg = buildSvg(doc);
  const blob = await svgToPngBlob(svg, scale);
  if (!blob) throw new Error('PNG encoding failed.');
  downloadBlob(blob, `${slugify(doc.title)}-2d.png`);
}

export async function downloadPNGFromCanvas(canvas, name = 'diagram-3d') {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG encoding failed.'));
        return;
      }
      downloadBlob(blob, `${slugify(name)}.png`);
      resolve(blob);
    }, 'image/png');
  });
}

export async function downloadPDF(doc) {
  const svg = buildSvg(doc);
  const blob = await svgToPngBlob(svg, 2);
  if (!blob) throw new Error('PDF rasterization failed.');
  const dataUrl = await new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.readAsDataURL(blob);
  });
  const { jsPDF } = await import('jspdf');
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = dataUrl;
  });
  const landscape = img.width >= img.height;
  const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pw = pdf.internal.pageSize.getWidth();
  const ph = pdf.internal.pageSize.getHeight();
  const margin = 24;
  const scale = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  pdf.setFillColor(11, 14, 20);
  pdf.rect(0, 0, pw, ph, 'F');
  pdf.addImage(dataUrl, 'PNG', (pw - w) / 2, (ph - h) / 2, w, h);
  pdf.save(`${slugify(doc.title)}.pdf`);
}

/* ------------------------------- 3D exports ------------------------------- */

async function buildExportScene(doc) {
  const THREE = await import('three');
  const { createNodeObject, createLinkObject } = await import('../three/geometry.js');
  const { worldNodes } = await import('./sceneMap.js');
  const scene = new THREE.Scene();
  const mapped = worldNodes(doc);
  const byId = new Map(mapped.map((n) => [n.id, n]));
  mapped.forEach((n) => {
    const obj = createNodeObject(THREE, n);
    obj.position.set(n.wx, 0, n.wz);
    scene.add(obj);
  });
  (doc.links || []).forEach((l) => {
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (!a || !b) return;
    const link = createLinkObject(THREE, { x: a.wx, z: a.wz }, { x: b.wx, z: b.wz }, a.color);
    scene.add(link);
  });
  return { THREE, scene };
}

export async function download3D(doc, format = 'glb') {
  const { THREE, scene } = await buildExportScene(doc);

  if (format === 'obj') {
    const { OBJExporter } = await import('three/examples/jsm/exporters/OBJExporter.js');
    const text = new OBJExporter().parse(scene);
    downloadBlob(new Blob([text], { type: 'model/obj' }), `${slugify(doc.title)}.obj`);
    return;
  }

  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const exporter = new GLTFExporter();
  const binary = format === 'glb';
  const result = await exporter.parseAsync(scene, { binary, onlyVisible: true });
  if (binary) {
    downloadBlob(new Blob([result], { type: 'model/gltf-binary' }), `${slugify(doc.title)}.glb`);
  } else {
    downloadBlob(
      new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' }),
      `${slugify(doc.title)}.gltf`,
    );
  }
  void THREE;
}

/* --------------------------- standalone HTML --------------------------- */

function transformThreeSource(source) {
  const match = source.match(/export\s*\{([\s\S]*?)\};?\s*$/);
  if (!match) throw new Error('Could not inline Three.js exports.');
  const pairs = match[1]
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split(/\s+as\s+/);
      return parts.length === 2
        ? `${JSON.stringify(parts[1])}:${parts[0]}`
        : `${JSON.stringify(parts[0])}:${parts[0]}`;
    });
  return `${source.slice(0, match.index)}globalThis.THREE={${pairs.join(',')}};`;
}

function parseExportEntries(list) {
  return list
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split(/\s+as\s+/);
      return parts.length === 2
        ? { local: parts[0], exported: parts[1] }
        : { local: entry, exported: entry };
    });
}

/** Three r180+ splits its build into core + renderer modules. Inline both,
 *  scoping core inside a closure so minified private identifiers cannot clash. */
function combineThreeBuilds(coreSource, moduleSource) {
  const coreMatch = coreSource.match(/export\s*\{([\s\S]*?)\};?\s*$/);
  if (!coreMatch) throw new Error('Could not read the Three.js core exports.');
  const coreExports = parseExportEntries(coreMatch[1]);
  const coreBody = coreSource.slice(0, coreMatch.index);
  const coreReturn = coreExports
    .map((entry) => `${JSON.stringify(entry.exported)}:${entry.local}`)
    .join(',');
  const coreWrap = `globalThis.__THREE_CORE__=(function(){\n${coreBody}\nreturn {${coreReturn}};\n})();`;

  const mod = moduleSource
    .replace(
      /import\s*\{([^}]*)\}\s*from\s*['"]\.\/three\.core\.js['"];?/g,
      (_match, names) => {
        const bindings = parseExportEntries(names)
          .map((entry) => (entry.local === entry.exported ? entry.local : `${entry.local}: ${entry.exported}`))
          .join(',');
        return `const {${bindings}} = globalThis.__THREE_CORE__;`;
      },
    )
    .replace(/export\s*(?:\*|\{[^}]*\})\s*from\s*['"]\.\/three\.core\.js['"];?/g, '');

  const modMatch = mod.match(/export\s*\{([\s\S]*?)\};?\s*$/);
  if (!modMatch) throw new Error('Could not read the Three.js renderer exports.');
  const coreNames = new Set(coreExports.map((entry) => entry.exported));
  const modEntries = parseExportEntries(modMatch[1])
    .map((entry) => {
      const value = coreNames.has(entry.local)
        ? `globalThis.__THREE_CORE__[${JSON.stringify(entry.local)}]`
        : entry.local;
      return `${JSON.stringify(entry.exported)}:${value}`;
    })
    .join(',');

  return `${coreWrap}\n${mod.slice(
    0,
    modMatch.index,
  )}\nglobalThis.THREE=Object.assign({},globalThis.__THREE_CORE__,{${modEntries}});`;
}

function stripModuleSyntax(source) {
  return source
    .replace(/^\s*import[^;]*;\s*$/gm, '')
    .replace(/^\s*export\s+(?=(function|const|let|class))/gm, '');
}

const VIEWER_RUNTIME = `
const THREE = window.THREE;
const doc = window.__PRISM_DOC__;
const canvas = document.getElementById('pf-canvas');
const labelLayer = document.getElementById('pf-labels');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e14);
scene.fog = new THREE.Fog(0x0b0e14, 28, 90);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x0a0f18, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(8, 16, 10);
scene.add(key);
const rim = new THREE.DirectionalLight(0x7c9cff, 1.3);
rim.position.set(-10, 8, -12);
scene.add(rim);
const grid = new THREE.GridHelper(80, 80, 0x223047, 0x151d29);
grid.position.y = -0.02;
scene.add(grid);
const root = new THREE.Group();
scene.add(root);

function buildScene() {
  const mapped = window.__PF_MAP__(doc);
  const byId = new Map();
  mapped.forEach(function (n) {
    const obj = window.__PF_NODE__(THREE, n);
    obj.position.set(n.wx, 0, n.wz);
    root.add(obj);
    byId.set(n.id, { data: n, obj: obj });
    const el = document.createElement('div');
    el.className = 'pf-label';
    el.textContent = n.label;
    labelLayer.appendChild(el);
    n.__el = el;
  });
  (doc.links || []).forEach(function (l) {
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (!a || !b) return;
    const link = window.__PF_LINK__(THREE, { x: a.data.wx, z: a.data.wz }, { x: b.data.wx, z: b.data.wz }, a.data.color);
    root.add(link);
    const curve = link.userData.curve;
    const parts = [];
    for (let i = 0; i < 3; i += 1) {
      const dot = window.__PF_DOT__(THREE, a.data.color, 0.055);
      root.add(dot);
      parts.push({ mesh: dot, offset: i / 3, curve: curve });
    }
    particles.push(parts);
  });
  return { mapped: mapped, byId: byId };
}

const particles = [];
const built = buildScene();
const mapped = built.mapped;

let cx = 0, cz = 0, radius = 12;
mapped.forEach(function (n) { cx += n.wx; cz += n.wz; });
if (mapped.length) { cx /= mapped.length; cz /= mapped.length; }
mapped.forEach(function (n) { radius = Math.max(radius, Math.hypot(n.wx - cx, n.wz - cz) + 5.5); });
const target = new THREE.Vector3(cx, 0.6, cz);
let theta = 0.85, phi = 0.95, dist = radius * 1.5;
let dragging = false, lx = 0, ly = 0, auto = true, flow = true;

function placeCamera() {
  camera.position.set(
    target.x + dist * Math.sin(phi) * Math.sin(theta),
    target.y + dist * Math.cos(phi),
    target.z + dist * Math.sin(phi) * Math.cos(theta)
  );
  camera.lookAt(target);
}
placeCamera();

canvas.addEventListener('pointerdown', function (e) { dragging = true; lx = e.clientX; ly = e.clientY; auto = false; if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', function (e) {
  if (!dragging) return;
  theta -= (e.clientX - lx) * 0.006;
  phi = Math.max(0.18, Math.min(1.45, phi - (e.clientY - ly) * 0.005));
  lx = e.clientX; ly = e.clientY; placeCamera();
});
window.addEventListener('pointerup', function () { dragging = false; });
canvas.addEventListener('wheel', function (e) {
  e.preventDefault();
  dist = Math.max(radius * 0.5, Math.min(radius * 4, dist + e.deltaY * 0.01));
  placeCamera();
}, { passive: false });

const btnFlow = document.getElementById('pf-flow');
const btnSpin = document.getElementById('pf-spin');
btnFlow.addEventListener('click', function () { flow = !flow; btnFlow.classList.toggle('on', flow); });
btnSpin.addEventListener('click', function () { auto = !auto; btnSpin.classList.toggle('on', auto); });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function animate() {
  const t = clock.getElapsedTime();
  if (auto && !dragging) { theta += 0.0016; placeCamera(); }
  root.traverse(function (o) {
    if (o.userData && o.userData.spinners) {
      o.userData.spinners.forEach(function (s) {
        if (s.axis === 'z') s.mesh.rotation.z = t * s.speed;
        else s.mesh.rotation.y = t * s.speed;
      });
    }
  });
  for (let p = 0; p < particles.length; p += 1) {
    for (let i = 0; i < particles[p].length; i += 1) {
      const part = particles[p][i];
      part.mesh.visible = flow;
      if (!flow) continue;
      const u = (t * 0.18 + part.offset) % 1;
      part.curve.getPointAt(u, tmp);
      part.mesh.position.copy(tmp);
    }
  }
  mapped.forEach(function (n) {
    if (!n.__el) return;
    tmp.set(n.wx, 2.15, n.wz).project(camera);
    const x = (tmp.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
    n.__el.style.transform = 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px)';
    n.__el.style.opacity = tmp.z > 1 ? '0' : '1';
  });
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();
`;

export async function buildStandaloneHTML(doc) {
  const coreRaw = await import('../../node_modules/three/build/three.core.js?raw');
  const moduleRaw = await import('../../node_modules/three/build/three.module.js?raw');
  const threeSrc = combineThreeBuilds(
    coreRaw.default || coreRaw,
    moduleRaw.default || moduleRaw,
  );
  const geomRaw = await import('../three/geometry.js?raw');
  const geometrySrc = stripModuleSyntax(geomRaw.default || geomRaw);
  const mapSrc = await import('./sceneMap.js?raw');
  const mapCode = (mapSrc.default || mapSrc)
    .replace(
      /^\s*import[^;]*from\s*['"]\.\/model\.js['"];?\s*$/m,
      'const NODE_W=190, NODE_H=84;\n',
    )
    .replace(/^\s*export\s+(?=(function|const|let|class))/gm, '');

  const runtime = `
(function(){
  ${geometrySrc}
  ${mapCode}
  window.__PF_MAP__ = function (d) { return worldNodes(d); };
  window.__PF_NODE__ = createNodeObject;
  window.__PF_LINK__ = createLinkObject;
  window.__PF_DOT__ = createParticle;
  ${VIEWER_RUNTIME}
})();
`;

  const safeDoc = JSON.stringify(doc).replace(/</g, '\\u003c');
  const title = esc(doc.title);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title} · PrismFlow 3D</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;background:#0b0e14;color:#e8eefb;font-family:Inter,"Segoe UI",system-ui,sans-serif;overflow:hidden}
  #pf-canvas{position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none}
  #pf-labels{position:fixed;inset:0;pointer-events:none}
  .pf-label{position:absolute;left:0;top:0;padding:5px 9px;border-radius:7px;background:rgba(9,13,20,.78);border:1px solid #26334a;font-size:11px;color:#c9d6ea;white-space:nowrap;backdrop-filter:blur(4px)}
  #pf-hud{position:fixed;left:22px;top:20px;z-index:3}
  #pf-hud h1{margin:0;font-size:17px;letter-spacing:-.2px}
  #pf-hud p{margin:6px 0 0;font-size:11px;color:#6f819b}
  #pf-tools{position:fixed;right:22px;top:20px;display:flex;gap:8px;z-index:3}
  #pf-tools button{background:rgba(15,22,33,.86);border:1px solid #26334a;color:#aebdd4;font:inherit;font-size:11px;padding:8px 12px;border-radius:8px;cursor:pointer}
  #pf-tools button.on{border-color:#5b7bff;color:#aebfff;background:rgba(91,123,255,.14)}
  #pf-tools button:hover{color:#fff}
  #pf-hint{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);font-size:10.5px;color:#5c6b82;letter-spacing:.4px}
  #pf-badge{position:fixed;right:22px;bottom:18px;font-size:10px;color:#5c6b82;letter-spacing:.08em;text-transform:uppercase}
</style>
</head>
<body>
<canvas id="pf-canvas"></canvas>
<div id="pf-labels"></div>
<div id="pf-hud"><h1>${title}</h1><p>${doc.nodes.length} nodes · ${doc.links.length} connections · standalone offline scene</p></div>
<div id="pf-tools"><button id="pf-flow" class="on">Flow</button><button id="pf-spin">Auto-orbit</button></div>
<div id="pf-hint">Drag to orbit · scroll to zoom · works fully offline</div>
<div id="pf-badge">PrismFlow 3D</div>
<script type="module">
${threeSrc}
</script>
<script type="module">
window.__PRISM_DOC__ = ${safeDoc};
${runtime}
</script>
</body>
</html>`;
}

export async function downloadStandalone(doc) {
  const html = await buildStandaloneHTML(doc);
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${slugify(doc.title)}-standalone.html`);
  return html;
}

export { bounds2d };
