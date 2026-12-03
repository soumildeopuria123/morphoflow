import dagre from 'dagre';
import { NODE_W, NODE_H } from './model.js';

/**
 * Layout a diagram with Dagre. Runs fully in the browser.
 * @param {{nodes:Array, links:Array}} doc
 * @param {'LR'|'TB'|'RL'|'BT'} direction
 */
export function layoutDoc(doc, direction = 'LR', opts = {}) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: direction,
    nodesep: opts.nodesep ?? 44,
    ranksep: opts.ranksep ?? 96,
    marginx: 40,
    marginy: 40,
    acyclicer: 'greedy',
    ranker: 'network-simplex',
  });
  g.setDefaultEdgeLabel(() => ({}));

  const nodes = doc.nodes || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }));
  (doc.links || []).forEach((l) => {
    if (byId.has(l.from) && byId.has(l.to)) g.setEdge(l.from, l.to);
  });

  dagre.layout(g);

  return {
    ...doc,
    direction,
    nodes: nodes.map((n) => {
      const p = g.node(n.id);
      if (!p) return n;
      return { ...n, x: Math.round(p.x - NODE_W / 2), y: Math.round(p.y - NODE_H / 2) };
    }),
  };
}

export function docBounds(doc, pad = 80) {
  const nodes = doc.nodes || [];
  if (!nodes.length) return { x: -300, y: -200, w: 600, h: 400 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  nodes.forEach((n) => {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + NODE_W);
    maxY = Math.max(maxY, n.y + NODE_H);
  });
  return {
    x: minX - pad,
    y: minY - pad,
    w: Math.max(240, maxX - minX + pad * 2),
    h: Math.max(180, maxY - minY + pad * 2),
  };
}

/** Simple deterministic force-free spread used for mind maps loaded without layout. */
export function radialLayout(doc, cx = 0, cy = 0, radius = 420) {
  const nodes = doc.nodes || [];
  const links = doc.links || [];
  if (!nodes.length) return doc;
  const root = nodes[0];
  const set = new Set();
  links.forEach((l) => {
    if (l.from === root.id) set.add(l.to);
  });
  const ring = [...set];
  return {
    ...doc,
    nodes: nodes.map((n, i) => {
      if (n.id === root.id) return { ...n, x: cx, y: cy };
      const idx = ring.indexOf(n.id);
      if (idx >= 0) {
        const a = (idx / Math.max(1, ring.length)) * Math.PI * 2 - Math.PI / 2;
        return { ...n, x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius };
      }
      const a = (i / nodes.length) * Math.PI * 2;
      return { ...n, x: cx + Math.cos(a) * (radius + 220), y: cy + Math.sin(a) * (radius + 220) };
    }),
  };
}
