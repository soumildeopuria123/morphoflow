var e=`import { NODE_W, NODE_H } from './model.js';

export const WORLD_SCALE = 1 / 72;

export function docCenter(doc) {
  const nodes = doc.nodes || [];
  if (!nodes.length) return { x: 0, y: 0 };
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
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

export function worldNodes(doc) {
  const c = docCenter(doc);
  return (doc.nodes || []).map((n) => ({
    ...n,
    wx: (n.x + NODE_W / 2 - c.x) * WORLD_SCALE,
    wz: (n.y + NODE_H / 2 - c.y) * WORLD_SCALE,
  }));
}

export function unmapPosition(doc, wx, wz) {
  const c = docCenter(doc);
  return {
    x: Math.round(wx / WORLD_SCALE + c.x - NODE_W / 2),
    y: Math.round(wz / WORLD_SCALE + c.y - NODE_H / 2),
  };
}

export function docWorldRadius(doc) {
  const nodes = worldNodes(doc);
  if (!nodes.length) return 3;
  let r = 0;
  nodes.forEach((n) => {
    r = Math.max(r, Math.hypot(n.wx, n.wz));
  });
  return Math.max(3, r + 2.5);
}
`;export{e as default};