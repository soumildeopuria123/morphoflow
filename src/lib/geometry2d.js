import { NODE_W, NODE_H } from './model.js';

export function nodeAnchors(a, b) {
  const acx = a.x + NODE_W / 2;
  const acy = a.y + NODE_H / 2;
  const bcx = b.x + NODE_W / 2;
  const bcy = b.y + NODE_H / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;

  if (Math.abs(dx) >= Math.abs(dy) * 0.9) {
    const dir = dx >= 0 ? 1 : -1;
    return {
      sx: acx + (NODE_W / 2 + 2) * dir,
      sy: acy,
      ex: bcx - (NODE_W / 2 + 8) * dir,
      ey: bcy,
      horizontal: true,
      dx,
      dy,
    };
  }
  const dir = dy >= 0 ? 1 : -1;
  return {
    sx: acx,
    sy: acy + (NODE_H / 2 + 2) * dir,
    ex: bcx,
    ey: bcy - (NODE_H / 2 + 8) * dir,
    horizontal: false,
    dx,
    dy,
  };
}

export function linkPath(a, b) {
  if (!a || !b) return null;
  const { sx, sy, ex, ey, horizontal } = nodeAnchors(a, b);
  if (horizontal) {
    const bend = Math.max(46, Math.abs(ex - sx) * 0.45);
    return {
      d: `M ${sx} ${sy} C ${sx + Math.sign(ex - sx || 1) * bend} ${sy}, ${
        ex - Math.sign(ex - sx || 1) * bend
      } ${ey}, ${ex} ${ey}`,
      mid: { x: (sx + ex) / 2, y: (sy + ey) / 2 },
    };
  }
  const bend = Math.max(40, Math.abs(ey - sy) * 0.45);
  return {
    d: `M ${sx} ${sy} C ${sx} ${sy + Math.sign(ey - sy || 1) * bend}, ${ex} ${
      ey - Math.sign(ey - sy || 1) * bend
    }, ${ex} ${ey}`,
    mid: { x: (sx + ex) / 2, y: (sy + ey) / 2 },
  };
}

export function docClipPath(id) {
  return `clip-${id}`;
}
