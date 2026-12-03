import { parse as parseJs } from 'acorn';
import { createDoc, inferType, makeNode, uid } from './model.js';

const MAX = 58;
const clip = (s, n = MAX) => {
  const t = String(s).replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

class Builder {
  constructor() {
    this.nodes = [];
    this.links = [];
    this.tableIndex = new Map();
  }

  node(label, type = 'node', opts = {}) {
    const n = makeNode({ label: label || ' ', type, x: 0, y: 0, ghost: !!opts.ghost });
    n.ghost = !!opts.ghost;
    this.nodes.push(n);
    return n.id;
  }

  link(a, b, label = '') {
    if (!a || !b || a === b) return;
    this.links.push({ id: uid('l'), from: a, to: b, label });
  }

  table(name, type = 'database') {
    const key = name.replace(/["`[\]]/g, '').trim();
    if (!key) return null;
    const existing = this.tableIndex.get(key);
    if (existing) return existing;
    const id = this.node(clip(key, 34), type);
    this.tableIndex.set(key, id);
    return id;
  }
}

const src = (ctx, node) => clip(ctx.code.slice(node.start, node.end).replace(/\s+/g, ' '), 46);

function walkStatements(stmts, prev, b, ctx) {
  let cur = prev;
  for (const stmt of stmts) {
    cur = walkStatement(stmt, cur, b, ctx) || cur;
  }
  return cur;
}

function functionNode(stmt, name, prev, b, ctx) {
  const params = stmt.params.map((p) => p.name || '…').join(', ');
  const fn = b.node(`${name}(${params})`, 'server');
  b.link(prev, fn);
  const body = stmt.body && stmt.body.body ? stmt.body.body : [];
  if (body.length) {
    const start = b.node('body', 'node', { ghost: true });
    b.link(fn, start, 'body');
    const last = walkStatements(body, start, b, { ...ctx, inFunction: true });
    const end = b.node(`return ${name}`.slice(0, 40), 'node', { ghost: true });
    b.link(last, end);
  }
  return fn;
}

function walkStatement(stmt, prev, b, ctx) {
  switch (stmt.type) {
    case 'FunctionDeclaration':
    case 'FunctionExpression':
      return functionNode(stmt, stmt.id ? stmt.id.name : 'anonymous', prev, b, ctx);

    case 'VariableDeclaration': {
      const decl = stmt.declarations[0];
      if (!decl) return prev;
      const name = decl.id.name || 'value';
      if (decl.init && /Function/.test(decl.init.type)) {
        return functionNode(decl.init, name, prev, b, ctx);
      }
      const node = b.node(`${stmt.kind === 'const' ? '' : `${stmt.kind} `}${name} = ${decl.init ? src(ctx, decl.init) : 'undefined'}`, 'node');
      b.link(prev, node);
      return node;
    }

    case 'IfStatement': {
      const dec = b.node(`if (${src(ctx, stmt.test)})`, 'decision');
      b.link(prev, dec);
      const join = b.node('after branch', 'node', { ghost: true });
      const thenStart = b.node('yes', 'node', { ghost: true });
      b.link(dec, thenStart, 'yes');
      let thenEnd = walkStatement(stmt.consequent, thenStart, b, ctx);
      b.link(thenEnd || thenStart, join);
      if (stmt.alternate) {
        const elseStart = b.node('no', 'node', { ghost: true });
        b.link(dec, elseStart, 'no');
        let elseEnd = walkStatement(stmt.alternate, elseStart, b, ctx);
        b.link(elseEnd || elseStart, join);
      } else {
        b.link(dec, join, 'no');
      }
      return join;
    }

    case 'ForStatement':
    case 'ForOfStatement':
    case 'ForInStatement':
    case 'WhileStatement':
    case 'DoWhileStatement': {
      const test = stmt.test ? src(ctx, stmt.test) : src(ctx, stmt.left || stmt.right);
      const loop = b.node(`loop · ${test}`, 'gear');
      b.link(prev, loop);
      const bodyStart = b.node('repeat', 'node', { ghost: true });
      b.link(loop, bodyStart, 'each');
      const bodyEnd = walkStatement(stmt.body, bodyStart, b, ctx);
      b.link(bodyEnd || bodyStart, loop, 'loop');
      const after = b.node('after loop', 'node', { ghost: true });
      b.link(loop, after, 'done');
      return after;
    }

    case 'ReturnStatement': {
      const r = b.node(`return ${stmt.argument ? src(ctx, stmt.argument) : ''}`.trim(), 'queue');
      b.link(prev, r);
      if (ctx.end) b.link(r, ctx.end);
      return ctx.end || r;
    }

    case 'ThrowStatement': {
      const t = b.node(`throw ${src(ctx, stmt.argument)}`, 'queue');
      b.link(prev, t);
      if (ctx.end) b.link(t, ctx.end);
      return ctx.end || t;
    }

    case 'ExpressionStatement': {
      const expr = stmt.expression;
      if (expr.type === 'CallExpression' || expr.type === 'AwaitExpression') {
        const n = b.node(src(ctx, stmt), 'api');
        b.link(prev, n);
        return n;
      }
      if (expr.type === 'AssignmentExpression') {
        const n = b.node(src(ctx, stmt), 'node');
        b.link(prev, n);
        return n;
      }
      return prev;
    }

    case 'SwitchStatement': {
      const dec = b.node(`switch (${src(ctx, stmt.discriminant)})`, 'decision');
      b.link(prev, dec);
      const join = b.node('after switch', 'node', { ghost: true });
      stmt.cases.forEach((c) => {
        const branch = b.node(c.test ? `case ${src(ctx, c.test)}` : 'default', 'node', { ghost: true });
        b.link(dec, branch);
        const end = walkStatements(c.consequent, branch, b, ctx);
        b.link(end, join);
      });
      return join;
    }

    case 'TryStatement': {
      const tr = b.node('try', 'gear');
      b.link(prev, tr);
      const join = b.node('after try', 'node', { ghost: true });
      const tryEnd = walkStatements(stmt.block.body, tr, b, ctx);
      b.link(tryEnd, join);
      if (stmt.handler) {
        const c = b.node(`catch ${stmt.handler.param?.name || ''}`.trim(), 'queue');
        b.link(tr, c, 'error');
        const catchEnd = walkStatements(stmt.handler.body.body, c, b, ctx);
        b.link(catchEnd, join);
      }
      if (stmt.finalizer) {
        const f = b.node('finally', 'gear');
        b.link(join, f);
        return walkStatements(stmt.finalizer.body, f, b, ctx);
      }
      return join;
    }

    case 'ClassDeclaration': {
      const n = b.node(`class ${stmt.id?.name || ''}`, 'server');
      b.link(prev, n);
      return n;
    }

    case 'BlockStatement':
      return walkStatements(stmt.body, prev, b, ctx);

    case 'EmptyStatement':
    case 'ImportDeclaration':
    case 'ExportNamedDeclaration':
    case 'ExportDefaultDeclaration':
    case 'BreakStatement':
    case 'ContinueStatement':
      return prev;

    default: {
      const label = src(ctx, stmt);
      if (!label || label === ';') return prev;
      const n = b.node(label, inferType(label));
      b.link(prev, n);
      return n;
    }
  }
}

export function convertJavaScript(code, title = 'Code Flow') {
  let ast;
  try {
    ast = parseJs(code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      allowHashBang: true,
    });
  } catch (err) {
    return { error: `JavaScript parse error: ${err.message}` };
  }

  const b = new Builder();
  const start = b.node('Start', 'user');
  const end = b.node('End', 'cloud');
  const ctx = { code, end };
  const last = walkStatements(ast.body, start, b, ctx);
  b.link(last, end);

  if (b.nodes.length <= 2) {
    return { error: 'No statements found to chart.' };
  }

  return {
    doc: createDoc({ title, direction: 'TB', nodes: b.nodes, links: b.links }),
    stats: { nodes: b.nodes.length, links: b.links.length },
  };
}

export function convertJSON(code, title = 'JSON Structure') {
  let data;
  try {
    data = JSON.parse(code);
  } catch (err) {
    return { error: `JSON parse error: ${err.message}` };
  }

  const b = new Builder();
  const rootId = b.node('JSON document', 'gear');
  const seen = new Set([rootId]);

  const walk = (value, parent, key, depth) => {
    if (depth > 5) return;
    const keyLabel = key === null ? '' : `${key}`;
    if (Array.isArray(value)) {
      const id = b.node(`${keyLabel || 'items'} · ${value.length}`, 'queue');
      b.link(parent, id);
      value.slice(0, 10).forEach((item, i) => walk(item, id, `[${i}]`, depth + 1));
      if (value.length > 10) {
        const more = b.node(`+${value.length - 10} more`, 'node', { ghost: true });
        b.link(id, more);
      }
      return;
    }
    if (value && typeof value === 'object') {
      const id = b.node(keyLabel || 'object', 'server');
      b.link(parent, id);
      Object.entries(value)
        .slice(0, 14)
        .forEach(([k, v]) => walk(v, id, k, depth + 1));
      return;
    }
    const label = `${keyLabel ? `${keyLabel}: ` : ''}${JSON.stringify(value)}`;
    const leaf = b.node(clip(label, 48), inferType(keyLabel || label));
    b.link(parent, leaf);
    seen.add(leaf);
  };

  if (Array.isArray(data)) {
    data.slice(0, 12).forEach((v, i) => walk(v, rootId, `[${i}]`, 1));
  } else if (data && typeof data === 'object') {
    Object.entries(data).forEach(([k, v]) => walk(v, rootId, k, 1));
  } else {
    walk(data, rootId, 'value', 1);
  }

  return {
    doc: createDoc({ title, direction: 'TB', nodes: b.nodes, links: b.links }),
    stats: { nodes: b.nodes.length, links: b.links.length },
  };
}

const cleanIdent = (raw) => raw.replace(/["`[\]]/g, '').split('.').pop().trim();

export function convertSQL(code, title = 'SQL Schema') {
  const statements = String(code)
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!statements.length) return { error: 'No SQL statements found.' };

  const b = new Builder();
  const tableLinks = new Set();
  let tables = 0;

  const linkTables = (a, c, label) => {
    if (!a || !c || a === c) return;
    const key = `${a}>${c}`;
    if (tableLinks.has(key)) return;
    tableLinks.add(key);
    b.link(a, c, label);
  };

  statements.forEach((stmt) => {
    const create = stmt.match(
      /^create\s+(?:or\s+replace\s+)?table\s+(?:if\s+not\s+exists\s+)?([\w."`[\]]+)\s*\(([\s\S]*)\)$/i,
    );
    if (create) {
      const name = cleanIdent(create[1]);
      const tableId = b.table(name, 'database');
      tables += 1;
      const body = create[2];
      const re = /(?:references|foreign\s+key\s*\([^)]*\)\s*references)\s+([\w."`[\]]+)/gi;
      let m;
      while ((m = re.exec(body))) {
        const target = b.table(cleanIdent(m[1]), 'database');
        linkTables(tableId, target, 'fk');
      }
      return;
    }

    const select = stmt.match(/^select\s+([\s\S]+?)\s+from\s+([\w."`[\]]+)([\s\S]*)$/i);
    if (select) {
      const query = b.node(`SELECT ${clip(select[1].replace(/\s+/g, ' '), 28)}`, 'api');
      const from = b.table(cleanIdent(select[2]), 'database');
      b.link(from, query, 'reads');
      const joinRe = /join\s+([\w."`[\]]+)/gi;
      let m;
      while ((m = joinRe.exec(select[3]))) {
        const t = b.table(cleanIdent(m[1]), 'database');
        b.link(t, query, 'joins');
      }
      return;
    }

    const insert = stmt.match(/^(insert\s+into|update|delete\s+from)\s+([\w."`[\]]+)/i);
    if (insert) {
      const t = b.table(cleanIdent(insert[2]), 'database');
      const op = b.node(clip(stmt.split(/\s+values\s+/i)[0], 34), 'gear');
      b.link(t, op, 'write');
      return;
    }

    const alter = stmt.match(/^alter\s+table\s+([\w."`[\]]+)/i);
    if (alter) {
      b.table(cleanIdent(alter[1]), 'database');
      return;
    }

    const q = b.node(clip(stmt, 44), 'gear');
    if (tables === 0) tables += 1;
    void q;
  });

  if (b.nodes.length === 0) return { error: 'Could not recognise any tables or queries.' };

  return {
    doc: createDoc({ title, direction: 'LR', nodes: b.nodes, links: b.links }),
    stats: { nodes: b.nodes.length, links: b.links.length },
  };
}

export function convertCode(code, language) {
  if (language === 'json') return convertJSON(code);
  if (language === 'sql') return convertSQL(code);
  return convertJavaScript(code);
}
