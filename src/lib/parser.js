import { createDoc, inferType, makeNode, uid } from './model.js';

const EDGE_SPLIT = /\s*(-\.->|==>|-->|---|-\.-)\s*/;
const SHAPE_HINT = {
  db: 'database',
  diamond: 'decision',
  round: 'api',
  hex: 'api',
  circle: 'node',
  stadium: 'gear',
  rect: 'node',
  sub: 'server',
  asym: 'queue',
};

function truncate(s, n = 80) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function parseEndpoint(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  const idm = s.match(/^([A-Za-z_][\w-]*)/);
  if (!idm) return null;
  const id = idm[1];
  s = s.slice(id.length).trim();
  let shape = '';

  if (s.startsWith('((') && s.endsWith('))')) {
    shape = 'circle';
    s = s.slice(2, -2);
  } else if (s.startsWith('[(') && s.endsWith(')]')) {
    shape = 'db';
    s = s.slice(2, -2);
  } else if (s.startsWith('([') && s.endsWith('])')) {
    shape = 'stadium';
    s = s.slice(2, -2);
  } else if (s.startsWith('[[') && s.endsWith(']]')) {
    shape = 'sub';
    s = s.slice(2, -2);
  } else if (s.startsWith('{{') && s.endsWith('}}')) {
    shape = 'hex';
    s = s.slice(2, -2);
  } else if (s.startsWith('>') && s.endsWith(']')) {
    shape = 'asym';
    s = s.slice(1, -1);
  } else if (s[0] === '[' && s.endsWith(']')) {
    shape = 'rect';
    s = s.slice(1, -1);
  } else if (s[0] === '(' && s.endsWith(')')) {
    shape = 'round';
    s = s.slice(1, -1);
  } else if (s[0] === '{' && s.endsWith('}')) {
    shape = 'diamond';
    s = s.slice(1, -1);
  } else if (s[0] === '[') {
    shape = 'rect';
    s = s.slice(1);
  } else if (s[0] === '(') {
    shape = 'round';
    s = s.slice(1);
  } else if (s[0] === '{') {
    shape = 'diamond';
    s = s.slice(1);
  }

  s = s.replace(/^["'`]|["'`]$/g, '').trim();
  return { id, label: s || id, shape };
}

function parseFlowSyntax(lines, title) {
  const nodeMap = new Map();
  const links = [];
  let direction = 'LR';
  let sawHeader = false;

  const ensure = (ep) => {
    if (!ep) return null;
    if (!nodeMap.has(ep.id)) {
      const inferred = inferType(ep.label);
      const type = inferred === 'node' && SHAPE_HINT[ep.shape] ? SHAPE_HINT[ep.shape] : inferred;
      nodeMap.set(
        ep.id,
        makeNode({ id: ep.id, label: truncate(ep.label), type, x: 0, y: 0 }),
      );
    }
    return nodeMap.get(ep.id).id;
  };

  lines.forEach((rawLine) => {
    let line = rawLine.replace(/%%.*$/, '').trim();
    if (!line || line.startsWith('//')) return;

    const header = line.match(/^(graph|flowchart)\s+(TD|TB|BT|RL|LR)\b/i);
    if (header) {
      sawHeader = true;
      const dir = header[2].toUpperCase();
      direction = dir === 'TD' ? 'TB' : dir;
      line = line.slice(header[0].length);
    }
    if (/^(subgraph|end|style|classDef|class|linkStyle|click|direction)\b/i.test(line)) return;
    if (/^%/.test(line)) return;

    // Unify Mermaid's `A -- text --> B` edge labels.
    line = line.replace(/--\s*([^->|]+?)\s*-->/g, (_m, label) => `-->|${label.trim()}|`);

    const chunks = line.split(';').map((c) => c.trim()).filter(Boolean);
    chunks.forEach((stmt) => {
      const parts = stmt.split(EDGE_SPLIT);
      if (parts.length === 1) {
        const only = parseEndpoint(stmt);
        if (only) ensure(only);
        return;
      }
      let prev = null;
      for (let i = 0; i < parts.length; i += 2) {
        let leftRaw = parts[i];
        const edge = parts[i + 1];
        let rightRaw = parts[i + 2];
        if (rightRaw) {
          const lm = rightRaw.match(/^\|([^|]*)\|\s*/);
          if (lm) rightRaw = rightRaw.slice(lm[0].length);
        }
        if (i === 0) {
          prev = ensure(parseEndpoint(leftRaw));
          if (!prev) continue;
        }
        const right = parseEndpoint(rightRaw);
        if (!right) {
          prev = null;
          continue;
        }
        const target = ensure(right);
        if (prev && target && prev !== target) {
          const labelMatch = (parts[i + 2] || '').match(/^\|([^|]*)\|/);
          links.push({
            id: uid('l'),
            from: prev,
            to: target,
            label: labelMatch ? labelMatch[1].trim() : '',
          });
        } else if (!edge && rightRaw) {
          // plain adjacency, no edge
        }
        prev = target;
      }
    });
  });

  if (!nodeMap.size) return null;
  return createDoc({
    title: title || 'Imported flow',
    direction,
    nodes: [...nodeMap.values()],
    links,
    ...(sawHeader ? {} : {}),
  });
}

function parseOutline(lines, title) {
  const nodeMap = new Map();
  const links = [];
  const stack = []; // { indent, id }
  const roots = [];
  let order = 0;
  let headingDepth = -1;

  const addNode = (label, type, ind) => {
    const n = makeNode({ label: truncate(label, 90), type, x: 0, y: 0 });
    n.order = order++;
    nodeMap.set(n.id, n);
    while (stack.length && stack[stack.length - 1].indent >= ind) stack.pop();
    if (stack.length) {
      links.push({ id: uid('l'), from: stack[stack.length - 1].id, to: n.id, label: '' });
    } else {
      roots.push(n.id);
    }
    stack.push({ indent: ind, id: n.id });
    return n;
  };

  lines.forEach((raw) => {
    const line = raw.replace(/\t/g, '  ').replace(/\s+$/, '');
    if (!line.trim()) return;
    if (/^\s*%%/.test(line)) return;
    const heading = line.match(/^(#+)\s+(.*)$/);
    if (heading) {
      const depth = heading[1].length - 1;
      headingDepth = depth;
      addNode(heading[2].trim(), 'gear', depth);
      return;
    }
    const bullet = line.match(/^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const indent =
        (headingDepth >= 0 ? headingDepth + 1 : 0) + Math.floor(bullet[1].length / 2);
      const text = bullet[2].trim();
      if (!text) return;
      const arrow = text.match(/^(.*?)\s*(?:-->|->|⇒|→)\s*(.*)$/);
      if (arrow && arrow[1] && arrow[2]) {
        const sourceLabel = arrow[1].replace(/\[[^\]]*\]$/, '').trim();
        const targetLabel = arrow[2].trim();
        const source = addNode(sourceLabel, inferType(sourceLabel), indent);
        const target = addNode(targetLabel, inferType(targetLabel), indent);
        links.push({ id: uid('l'), from: source.id, to: target.id, label: '' });
        return;
      }
      addNode(text, inferType(text), indent);
      return;
    }
    if (/^\s*---+\s*$/.test(line)) return;
    addNode(line.trim(), inferType(line.trim()), 0);
  });

  if (!nodeMap.size) return null;

  let nodes = [...nodeMap.values()];
  // Multiple disconnected top-level entries get a soft canopy node for structure.
  if (roots.length > 1 && title) {
    const root = makeNode({ label: truncate(title, 60), type: 'gear', x: 0, y: 0 });
    root.order = -1;
    roots.forEach((rid) => links.push({ id: uid('l'), from: root.id, to: rid, label: '' }));
    nodes = [root, ...nodes];
  }
  return createDoc({ title: title || 'Imported outline', direction: 'LR', nodes, links });
}

/**
 * Offline text-to-diagram parser.
 * Accepts Mermaid-style graph syntax, arrow lines, Markdown headings and nested bullets.
 */
export function parseDiagramText(text, title = 'Imported diagram') {
  const source = String(text || '');
  const lines = source.split(/\r?\n/);
  const looksLikeFlow =
    /^\s*(graph|flowchart)\s+/im.test(source) ||
    /(-->|---|-\.->|==>)/.test(source) ||
    /^\s*[A-Za-z_][\w-]*\s*[\[({]/m.test(source);

  const doc = looksLikeFlow
    ? parseFlowSyntax(lines, title)
    : parseOutline(lines, title);

  if (!doc) {
    return { error: 'Nothing to parse. Try “Web App --> API --> Database” or a bullet list.' };
  }
  return { doc };
}

export { parseEndpoint, truncate };
