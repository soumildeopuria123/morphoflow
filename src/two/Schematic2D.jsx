import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NODE_H, NODE_TYPES, NODE_W } from '../lib/model.js';
import { docBounds } from '../lib/layout.js';
import { linkPath } from '../lib/geometry2d.js';
import { svgIcon } from '../lib/svgIcon.js';

const clip = (s, n = 24) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default function Schematic2D({
  doc,
  selectedId,
  onSelect,
  onMoveNode,
  playing,
  presentation,
  tool,
  connectFrom,
  selectedLinkId,
  onSelectLink,
}) {
  const svgRef = useRef(null);
  const viewRef = useRef({ x: 0, y: 0, k: 1 });
  const dragRef = useRef(null);
  const panRef = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  viewRef.current = view;

  const b = useMemo(() => docBounds(doc, 110), [doc]);
  const byId = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);

  const colors = useMemo(() => {
    const list = [...new Set(doc.nodes.map((n) => n.color))];
    return new Map(list.map((c, i) => [c, `arw-${i}`]));
  }, [doc.nodes]);

  const viewPoint = (event) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };

  const startNodeDrag = (event, node) => {
    event.stopPropagation();
    onSelect(node.id);
    if (tool === 'link') return;
    const v = viewRef.current;
    const p = viewPoint(event);
    dragRef.current = {
      id: node.id,
      ox: (p.x - v.x) / v.k - node.x,
      oy: (p.y - v.y) / v.k - node.y,
      moved: false,
    };
    event.currentTarget.ownerSVGElement?.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const v = viewRef.current;
    const p = viewPoint(event);
    const drag = dragRef.current;
    if (drag) {
      drag.moved = true;
      onMoveNode(
        drag.id,
        Math.round((p.x - v.x) / v.k - drag.ox),
        Math.round((p.y - v.y) / v.k - drag.oy),
      );
      return;
    }
    if (panRef.current) {
      const st = panRef.current;
      setView((prev) => ({ ...prev, x: st.vx + (p.x - st.start.x), y: st.vy + (p.y - st.start.y) }));
    }
  };

  const endPointer = () => {
    dragRef.current = null;
    panRef.current = null;
  };

  const startPan = (event) => {
    if (event.button !== 0) return;
    const p = viewPoint(event);
    panRef.current = { start: p, vx: view.x, vy: view.y };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const p = viewPoint(event);
      setView((v) => {
        const k = Math.min(2.6, Math.max(0.35, v.k * (event.deltaY > 0 ? 0.92 : 1.08)));
        return { k, x: p.x - (p.x - v.x) * (k / v.k), y: p.y - (p.y - v.y) * (k / v.k) };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    setView({ x: 0, y: 0, k: 1 });
    panRef.current = null;
    dragRef.current = null;
  }, [doc.id]);

  useEffect(() => {
    if (!presentation?.active || !presentation.nodeId) return;
    const node = doc.nodes.find((n) => n.id === presentation.nodeId);
    if (!node) return;
    const k = 1.18;
    setView({
      k,
      x: b.x + b.w / 2 - (node.x + NODE_W / 2) * k,
      y: b.y + b.h / 2 - (node.y + NODE_H / 2) * k,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentation?.nodeId, presentation?.active]);

  const zoom = (factor) => {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    if (!rect) return;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    setView((v) => {
      const k = Math.min(2.6, Math.max(0.35, v.k * factor));
      return { k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) };
    });
  };

  const presenting = presentation?.active;

  return (
    <div className="schematic-host">
      <svg
        ref={svgRef}
        className={`schematic${presenting ? ' presenting' : ''}`}
        viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={startPan}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerLeave={endPointer}
      >
        <defs>
          <pattern id="grid2d" width="26" height="26" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.85" fill="#223047" />
          </pattern>
          {[...colors.entries()].map(([color, id]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
            </marker>
          ))}
        </defs>

        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="url(#grid2d)" opacity="0.5" />

        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <g className="links">
            {doc.links.map((l) => {
              const a = byId.get(l.from);
              const c = byId.get(l.to);
              if (!a || !c) return null;
              const p = linkPath(a, c);
              if (!p) return null;
              const pid = `p-${l.id}`;
              const dim = presenting && !(presentation.nodeId === l.from || presentation.nodeId === l.to);
              return (
                <g key={l.id} className={dim ? 'dim' : ''}>
                  {playing && (
                    <path
                      d={p.d}
                      fill="none"
                      stroke={a.color}
                      strokeWidth="5"
                      strokeOpacity="0.09"
                      strokeLinecap="round"
                    />
                  )}
                  <path
                    id={pid}
                    d={p.d}
                    fill="none"
                    stroke={a.color}
                    strokeWidth={selectedLinkId === l.id ? 2.8 : 1.6}
                    strokeOpacity={selectedLinkId === l.id ? 0.95 : 0.5}
                    markerEnd={`url(#${colors.get(a.color)})`}
                  />
                  {/* Wide invisible copy of the arrow so it is easy to tap and label. */}
                  <path
                    d={p.d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="16"
                    strokeLinecap="round"
                    className="link-hit"
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      onSelectLink?.(l.id);
                    }}
                  />
                  {playing && (
                    <>
                      <path
                        d={p.d}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="1.4"
                        strokeOpacity="0.6"
                        strokeDasharray="2 12"
                        className="flow-dash"
                      />
                      {[0, 1, 2].map((i) => (
                        <circle key={i} r={i === 0 ? 3.4 : 2.4} fill={i === 0 ? '#ffffff' : a.color}>
                          <animateMotion
                            dur={`${2.2 + i * 0.5}s`}
                            begin={`${-i * 0.7}s`}
                            repeatCount="indefinite"
                          >
                            <mpath href={`#${pid}`} />
                          </animateMotion>
                        </circle>
                      ))}
                    </>
                  )}
                  {l.label && (
                    <g className="edge-label" pointerEvents="none">
                      <rect
                        x={p.mid.x - (l.label.length * 3.2 + 9)}
                        y={p.mid.y - 10}
                        width={l.label.length * 6.4 + 18}
                        height="19"
                        rx="6"
                      />
                      <text x={p.mid.x} y={p.mid.y + 3} textAnchor="middle">
                        {l.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          <g className="nodes">
            {doc.nodes.map((n) => {
              const type = NODE_TYPES[n.type] || NODE_TYPES.node;
              const focus = presenting && presentation.nodeId === n.id;
              const dim = presenting && !focus;
              if (n.ghost) {
                return (
                  <circle
                    key={n.id}
                    cx={n.x + NODE_W / 2}
                    cy={n.y + NODE_H / 2}
                    r="6"
                    fill={n.color}
                    fillOpacity="0.35"
                    stroke={n.color}
                    strokeOpacity="0.6"
                  />
                );
              }
              return (
                <g
                  key={n.id}
                  className={`node${selectedId === n.id ? ' selected' : ''}${focus ? ' focus' : ''}${
                    dim ? ' dim' : ''
                  }${connectFrom === n.id ? ' connect-source' : ''}`}
                  transform={`translate(${n.x} ${n.y})`}
                  data-node-id={n.id}
                  onPointerDown={(event) => startNodeDrag(event, n)}
                >
                  <rect className="node-bg" width={NODE_W} height={NODE_H} rx="14" />
                  <rect
                    x="0"
                    y="14"
                    width="3.5"
                    height={NODE_H - 28}
                    rx="2"
                    fill={n.color}
                    opacity="0.9"
                  />
                  <circle cx="34" cy={NODE_H / 2} r="16" fill={n.color} opacity="0.14" />
                  <g
                    transform={`translate(22 ${NODE_H / 2 - 12})`}
                    fill="none"
                    stroke={n.color}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dangerouslySetInnerHTML={{ __html: svgIcon(n.type) }}
                  />
                  <text className="node-label" x="60" y={NODE_H / 2 - 1}>
                    {clip(n.label)}
                  </text>
                  <text className="node-caption" x="60" y={NODE_H / 2 + 15}>
                    {type.label.toUpperCase()}
                  </text>
                  {selectedId === n.id && (
                    <rect
                      x="-5"
                      y="-5"
                      width={NODE_W + 10}
                      height={NODE_H + 10}
                      rx="18"
                      fill="none"
                      stroke={n.color}
                      strokeOpacity="0.55"
                      strokeDasharray="5 5"
                    />
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      <div className="zoom-controls">
        <button type="button" onClick={() => zoom(1.2)} title="Zoom in" aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoom(1 / 1.2)} title="Zoom out" aria-label="Zoom out">
          −
        </button>
        <button
          type="button"
          onClick={() => setView({ x: 0, y: 0, k: 1 })}
          title="Fit diagram"
          aria-label="Fit diagram"
        >
          ⤢
        </button>
      </div>

      {doc.nodes.length === 0 && (
        <div className="empty-state">
          <h2>Blank canvas</h2>
          <p>Add an element, load a template, or paste text to generate a diagram.</p>
        </div>
      )}
    </div>
  );
}
