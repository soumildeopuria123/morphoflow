import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  Globe,
  HardDrive,
  Layers,
  LayoutTemplate,
  Link2,
  Loader2,
  LogOut,
  MousePointer2,
  Pause,
  Play,
  Presentation,
  Plus,
  Redo2,
  RefreshCw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
  Wand2,
  WifiOff,
  X,
  Box,
} from 'lucide-react';
import Scene3D from './three/Scene3D.jsx';
import Schematic2D from './two/Schematic2D.jsx';
import {
  NODE_TYPES,
  SAMPLE_TEXT,
  TEMPLATES,
  TYPE_KEYS,
  createDoc,
  makeNode,
  templateToDoc,
  uid,
} from './lib/model.js';
import { layoutDoc } from './lib/layout.js';
import { parseDiagramText } from './lib/parser.js';
import { convertCode } from './lib/codeToFlow.js';
import { loadAutosave, saveAutosave } from './lib/persistence.js';
import { clearSession, loadSession, saveSession } from './lib/auth.js';
import AuthScreen from './AuthScreen.jsx';
import { svgIcon } from './lib/svgIcon.js';
import * as Exports from './lib/exporters.js';

const stamp = (doc) => ({ ...doc, updatedAt: Date.now() });

function reducer(state, action) {
  switch (action.type) {
    case 'replace':
      return { doc: stamp(action.doc), past: action.keepHistory ? state.past : [], future: [] };
    case 'reset':
      /* Wipe the canvas immediately when the signed-in account changes, so one
         account's diagram can never appear on another account's screen. */
      return { doc: null, past: [], future: [] };
    case 'commit': {
      const next = typeof action.updater === 'function' ? action.updater(state.doc) : action.doc;
      if (!next) return state;
      return {
        doc: stamp(next),
        past: [...state.past.slice(-49), state.doc].filter(Boolean),
        future: [],
      };
    }
    case 'patch': {
      const next = action.updater(state.doc);
      if (!next) return state;
      return { ...state, doc: stamp(next) };
    }
    case 'undo': {
      if (!state.past.length) return state;
      const prev = state.past[state.past.length - 1];
      return { doc: prev, past: state.past.slice(0, -1), future: [state.doc, ...state.future] };
    }
    case 'redo': {
      if (!state.future.length) return state;
      const next = state.future[0];
      return { doc: next, past: [...state.past, state.doc], future: state.future.slice(1) };
    }
    default:
      return state;
  }
}

const DIRECTION_LABEL = { LR: 'Left → right', TB: 'Top → bottom', RL: 'Right → left', BT: 'Bottom → top' };

function Glyph({ type, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svgIcon(type) }}
    />
  );
}

function Modal({ title, subtitle, onClose, children, wide = false }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const JS_SAMPLE = `function processOrder(order) {
  if (!order.items.length) {
    throw new Error('Empty order');
  }
  const total = calculateTotal(order.items);
  for (const item of order.items) {
    reserveStock(item);
  }
  if (order.coupon) {
    applyDiscount(order, order.coupon);
  }
  return chargeCustomer(order, total);
}`;

const JSON_SAMPLE = `{
  "project": "Prism One",
  "components": ["chassis", "electronics", "battery"],
  "electronics": {
    "board": "PF-Main-A1",
    "wireless": "WiFi 6E",
    "ports": ["USB-C", "HDMI"]
  },
  "launch": { "beta": "Q3", "general": "Q4" }
}`;

const SQL_SAMPLE = `CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  team_id INT REFERENCES teams(id)
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  total NUMERIC
);

SELECT u.email, o.total FROM users u
JOIN orders o ON o.user_id = u.id;`;

function TextImportPanel({ doc, onApply }) {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  const parse = () => {
    const result = parseDiagramText(text, doc.title || 'Imported diagram');
    if (result.error) {
      setError(result.error);
      setPreview(null);
      return null;
    }
    setError('');
    setPreview(result.doc);
    return result.doc;
  };

  return (
    <div className="stack">
      <p className="muted">
        Mermaid-style graphs, arrow lines, Markdown headings, and nested bullet lists are parsed locally —
        no network request leaves this tab.
      </p>
      <textarea
        className="code-input"
        rows={12}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPreview(null);
          setError('');
        }}
        spellCheck={false}
      />
      {error && <div className="inline-error">{error}</div>}
      <div className="row-between">
        <div className="muted small">
          {preview
            ? `${preview.nodes.length} nodes · ${preview.links.length} connections`
            : 'Supports graph LR/TD, -->, -.-&gt;, bullets and headings'}
        </div>
        <div className="row-gap">
          <button type="button" className="btn ghost" onClick={parse}>
            Preview
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              const parsed = parse();
              if (!parsed) return;
              onApply(layoutDoc(parsed, parsed.direction || 'LR'), 'Diagram generated from text');
            }}
          >
            Generate diagram
          </button>
        </div>
      </div>
    </div>
  );
}

const KID_EXAMPLES = [
  {
    label: 'Morning routine',
    title: 'My morning routine',
    steps: ['Wake up', 'Brush my teeth', 'Eat breakfast', 'Pack my bag', 'Go to school'],
  },
  {
    label: 'Plant a seed',
    title: 'How a plant grows',
    steps: ['Plant the seed', 'Water it', 'Sunlight', 'A tiny sprout', 'A big plant'],
  },
  {
    label: 'Make tea',
    title: 'How to make tea',
    steps: ['Boil water', 'Put a tea bag in a cup', 'Pour the water', 'Wait 3 minutes', 'Drink it'],
  },
];

const KID_STEP_LIMIT = 12;

/* Ideas for the words on a connection, so nobody has to think of one from scratch. */
const EDGE_SUGGESTIONS = ['is a', 'then', 'yes', 'no', 'teaches', 'reports to'];

function QuickCreate({ doc, onApply, autoFocus = false }) {
  const [mode, setMode] = useState('blocks');
  const [steps, setSteps] = useState([]);
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!autoFocus) return undefined;
    const timer = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [autoFocus]);

  const addStep = () => {
    const label = draft.trim();
    if (!label) {
      setError('Type what happens next, then press Add.');
      inputRef.current?.focus();
      return;
    }
    if (steps.length >= KID_STEP_LIMIT) {
      setError(`That is a lot of steps! Keep it to ${KID_STEP_LIMIT} so it stays easy to read.`);
      return;
    }
    setSteps((list) => [...list, label]);
    setDraft('');
    setError('');
    inputRef.current?.focus();
  };

  const removeStep = (index) => {
    setSteps((list) => list.filter((_, i) => i !== index));
    setError('');
  };

  const buildFromSteps = () => {
    if (!steps.length) {
      setError('Add at least one step first — try “Wake up”.');
      return;
    }
    const nodes = steps.map((label, i) => makeNode({ label, x: 0, y: i * 120 }));
    const links = nodes.slice(1).map((node, i) => ({
      id: uid('l'),
      from: nodes[i].id,
      to: node.id,
      label: '',
    }));
    const diagram = createDoc({
      title: title.trim() || `${steps[0]} flow`,
      nodes,
      links,
      direction: 'TB',
    });
    setError('');
    onApply(
      layoutDoc(diagram, 'TB'),
      `Made a flowchart with ${steps.length} step${steps.length === 1 ? '' : 's'}`,
    );
  };

  const loadExample = (example) => {
    setSteps(example.steps);
    setTitle(example.title);
    setDraft('');
    setError('');
    inputRef.current?.focus();
  };

  const createFromText = () => {
    if (!text.trim()) {
      setError('Type a flow first — arrows or a bullet list both work.');
      return;
    }
    const parsed = parseDiagramText(text, doc?.title || 'My workflow');
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setError('');
    onApply(
      layoutDoc(parsed.doc, parsed.doc.direction || 'LR'),
      `Created ${parsed.doc.nodes.length} nodes from your text`,
    );
  };

  return (
    <section className="quick-create">
      <div className="quick-title">
        <span className="quick-mark">
          <Sparkles size={14} />
        </span>
        <div>
          <h3>Build a flowchart</h3>
          <p>Add one step at a time — arrows join them up for you.</p>
        </div>
      </div>

      {mode === 'blocks' ? (
        <>
          <div className="quick-add-row">
            <input
              ref={inputRef}
              className="quick-step-input"
              value={draft}
              maxLength={60}
              placeholder="Next step, e.g. Eat breakfast"
              onChange={(event) => {
                setDraft(event.target.value);
                setError('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addStep();
                }
              }}
              spellCheck={false}
              aria-label="Next step"
            />
            <button
              type="button"
              className="btn primary quick-add-btn"
              onClick={addStep}
              disabled={!draft.trim()}
            >
              <Plus size={15} /> Add
            </button>
          </div>
          {steps.length === 0 ? (
            <div className="quick-first-hint">
              <span>
                <i>1</i> Type a step, like “Wake up”
              </span>
              <span>
                <i>2</i> Press Add — the box and arrow appear
              </span>
            </div>
          ) : (
            <p className="quick-hint left">Press Enter to add · arrows appear on their own</p>
          )}

          {steps.length ? (
            <ol className="quick-steps">
              {steps.map((step, i) => (
                <li key={`${step}-${i}`} className="quick-step">
                  <span className="quick-step-num">{i + 1}</span>
                  <span className="quick-step-label">{step}</span>
                  <button
                    type="button"
                    onClick={() => removeStep(i)}
                    aria-label={`Remove ${step}`}
                    title="Remove this step"
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="quick-empty">Nothing yet — your first box shows up here.</p>
          )}

          <input
            className="quick-name"
            value={title}
            maxLength={40}
            placeholder="Name your flowchart (optional)"
            onChange={(event) => setTitle(event.target.value)}
            aria-label="Flowchart name"
          />

          {error && <div className="inline-error quick-error">{error}</div>}

          <div className="quick-examples">
            <span>Try</span>
            {KID_EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => loadExample(example)}
                title={example.steps.join(' → ')}
              >
                {example.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn primary full quick-go"
            onClick={buildFromSteps}
            disabled={!steps.length}
          >
            <Wand2 size={15} /> Make my diagram
          </button>
        </>
      ) : (
        <>
          <textarea
            ref={inputRef}
            className="quick-input"
            rows={4}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError('');
            }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                createFromText();
              }
            }}
            placeholder={'customer[Customer] --> web[Web app] --> api[API]\napi --> db[(Database)]'}
            spellCheck={false}
            aria-label="Describe your workflow"
          />

          {error && <div className="inline-error quick-error">{error}</div>}

          <button
            type="button"
            className="btn primary full"
            onClick={createFromText}
            disabled={!text.trim()}
          >
            <Wand2 size={15} /> Create diagram
          </button>
          <p className="quick-hint">Ctrl + Enter · parsed on this device</p>
        </>
      )}

      <button
        type="button"
        className="quick-switch"
        onClick={() => {
          setMode(mode === 'blocks' ? 'text' : 'blocks');
          setError('');
        }}
      >
        {mode === 'blocks' ? 'Advanced: type a whole flow at once →' : '← Back to adding boxes'}
      </button>
    </section>
  );
}

function CodeImportPanel({ onApply }) {
  const [language, setLanguage] = useState('js');
  const [codes, setCodes] = useState({ js: JS_SAMPLE, json: JSON_SAMPLE, sql: SQL_SAMPLE });
  const [error, setError] = useState('');
  const [stats, setStats] = useState(null);

  const generate = () => {
    const result = convertCode(codes[language], language);
    if (result.error) {
      setError(result.error);
      setStats(null);
      return;
    }
    setError('');
    setStats(result.stats || { nodes: result.doc.nodes.length, links: result.doc.links.length });
    const direction = language === 'js' ? 'TB' : 'LR';
    onApply(layoutDoc(result.doc, direction), `${language.toUpperCase()} parsed into ${
      result.doc.nodes.length
    } nodes`);
  };

  return (
    <div className="stack">
      <div className="tabs">
        {[
          ['js', 'JavaScript'],
          ['json', 'JSON'],
          ['sql', 'SQL'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={language === id ? 'tab active' : 'tab'}
            onClick={() => {
              setLanguage(id);
              setError('');
              setStats(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="muted">
        {language === 'js' &&
          'Acorn parses the syntax tree in-browser: functions, branches, loops and calls become a flowchart.'}
        {language === 'json' &&
          'JSON structure is walked locally into an object/array tree with inferred element types.'}
        {language === 'sql' && 'Tables, foreign keys, joins and queries are mapped into a schema graph.'}
      </p>
      <textarea
        className="code-input"
        rows={13}
        value={codes[language]}
        onChange={(event) => setCodes((prev) => ({ ...prev, [language]: event.target.value }))}
        spellCheck={false}
      />
      {error && <div className="inline-error">{error}</div>}
      <div className="row-between">
        <div className="muted small">{stats ? `${stats.nodes} nodes · ${stats.links} links` : 'Runs 100% offline'}</div>
        <button type="button" className="btn primary" onClick={generate}>
          <FileCode2 size={15} /> Build flowchart
        </button>
      </div>
    </div>
  );
}

function ExportPanel({ doc, view, setView, sceneApi, toast }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const run = async (id, label, task) => {
    setBusy(id);
    setError('');
    try {
      await task();
      toast(`${label} ready`);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy('');
    }
  };

  const capture3d = async () => {
    if (view !== '3d') {
      setView('3d');
      await new Promise((resolve) => setTimeout(resolve, 550));
    }
    const canvas = sceneApi.current?.getCanvas();
    if (!canvas) throw new Error('The 3D scene is not ready yet — try again in a moment.');
    await Exports.downloadPNGFromCanvas(canvas, doc.title);
  };

  const options = [
    {
      id: 'json',
      icon: FileJson,
      title: 'Project file',
      desc: 'Editable .prism.json with nodes, links and metadata.',
      run: () => Exports.saveProject(doc),
    },
    {
      id: 'svg',
      icon: Layers,
      title: 'Vector SVG',
      desc: 'Scalable 2D schematic built from live layout data.',
      run: () => Exports.downloadSVG(doc),
    },
    {
      id: 'png2d',
      icon: FileImage,
      title: '2D PNG',
      desc: 'High-resolution raster of the flat schematic.',
      run: () => Exports.downloadPNG(doc, 2),
    },
    {
      id: 'png3d',
      icon: Box,
      title: '3D PNG',
      desc: 'Snapshot of the current 3D scene and camera.',
      run: capture3d,
    },
    {
      id: 'pdf',
      icon: FileText,
      title: 'PDF document',
      desc: 'A4 PDF with the diagram fitted and titled.',
      run: () => Exports.downloadPDF(doc),
    },
    {
      id: 'glb',
      icon: Box,
      title: 'GLB model',
      desc: 'Binary glTF with procedural geometry and materials.',
      run: () => Exports.download3D(doc, 'glb'),
    },
    {
      id: 'gltf',
      icon: Box,
      title: 'glTF model',
      desc: 'JSON glTF scene for Blender, Unity or the web.',
      run: () => Exports.download3D(doc, 'gltf'),
    },
    {
      id: 'obj',
      icon: FileText,
      title: 'OBJ mesh',
      desc: 'Universal OBJ geometry, no materials.',
      run: () => Exports.download3D(doc, 'obj'),
    },
    {
      id: 'html',
      icon: Globe,
      title: 'Standalone HTML',
      desc: 'One self-contained offline file with the orbitable 3D viewer.',
      run: async () => {
        const html = await Exports.downloadStandalone(doc);
        toast(`Standalone viewer saved · ${Math.round(html.length / 1024)} KB, fully offline`);
      },
    },
  ];

  const importFile = async (file) => {
    if (!file) return;
    try {
      const next = await Exports.readProjectFile(file);
      const laid = next.nodes.length ? next : layoutDoc(next, 'LR');
      toast(`Imported “${laid.title}”`);
      window.dispatchEvent(new CustomEvent('prismflow:load', { detail: laid }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="stack">
      <div className="export-grid">
        {options.map(({ id, icon: Icon, title, desc, run: task }) => (
          <button
            key={id}
            type="button"
            className="export-card"
            onClick={() => run(id, title, task)}
            disabled={!!busy}
          >
            <span className="export-icon">
              {busy === id ? <Loader2 size={18} className="spin" /> : <Icon size={18} />}
            </span>
            <span>
              <strong>{title}</strong>
              <em>{desc}</em>
            </span>
          </button>
        ))}
      </div>
      {error && <div className="inline-error">{error}</div>}
      <div className="row-between import-row">
        <div className="muted small">Bring a project back in, or start clean.</div>
        <div className="row-gap">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => importFile(event.target.files?.[0])}
          />
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Import project
          </button>
        </div>
      </div>
      <p className="muted tiny">
        Exports are generated on this device. The standalone viewer inlines Three.js and the scene, so it
        opens with no server and no internet connection.
      </p>
    </div>
  );
}

function CollabPanel({ collab, onStart, onStop, toast }) {
  const [room, setRoom] = useState(collab.room || '');

  const link = collab.room
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(collab.room)}`
    : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Room link copied');
    } catch {
      toast('Copy failed — select the link manually', 'error');
    }
  };

  return (
    <div className="stack">
      <p className="muted">
        Live sessions ride Yjs CRDT updates over y-webrtc peers. No account, database or API key — just a
        room name both people type in.
      </p>
      <label className="field">
        <span>Room name</span>
        <div className="row-gap">
          <input
            value={room}
            onChange={(event) => setRoom(event.target.value)}
            placeholder="e.g. launch-review"
            disabled={collab.active}
          />
          {!collab.active ? (
            <button type="button" className="btn primary" onClick={() => onStart(room)}>
              <Users size={15} /> Start
            </button>
          ) : (
            <button type="button" className="btn danger" onClick={onStop}>
              Leave
            </button>
          )}
        </div>
      </label>

      {collab.active && (
        <div className="collab-status">
          <span className={`status-dot ${collab.status}`} />
          <div>
            <strong>{collab.status === 'connected' ? 'Connected' : 'Connecting…'}</strong>
            <span>
              {collab.peers} peer{collab.peers === 1 ? '' : 's'} · room “{collab.room}”
            </span>
          </div>
        </div>
      )}

      {collab.active && (
        <div className="field">
          <span>Shareable room link</span>
          <div className="row-gap">
            <input readOnly value={link} onFocus={(event) => event.target.select()} />
            <button type="button" className="btn ghost" onClick={copy} aria-label="Copy room link">
              <Copy size={15} />
            </button>
          </div>
        </div>
      )}
      <p className="muted tiny">
        Updates are relayed peer-to-peer and also apply locally. Keep the tab open while collaborating;
        the room ends when everyone leaves.
      </p>
    </div>
  );
}

function LocalAIPanel({ ai, onLoad, onGenerate }) {
  const [prompt, setPrompt] = useState(
    'Design a checkout flow: customer, web app, API gateway, auth, orders, payments, queue and a database.',
  );
  const gpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const busy = ai.status === 'loading' || ai.status === 'generating';

  return (
    <div className="stack">
      <div className="ai-status">
        <Sparkles size={18} />
        <div>
          <strong>{gpu ? 'WebGPU detected' : 'WebGPU not available'}</strong>
          <span>
            {gpu
              ? 'A quantised model can run entirely on this GPU. First run downloads the weights once, then works offline.'
              : 'Use Chrome or Edge 113+ on a machine with a supported GPU to run local models.'}
          </span>
        </div>
      </div>

      <label className="field">
        <span>Model</span>
        <select value={ai.model} onChange={(event) => onLoad(event.target.value)} disabled={busy}>
          <option value="Llama-3.2-1B-Instruct-q4f32_1-MLC">Llama 3.2 1B · fast</option>
          <option value="Qwen2.5-1.5B-Instruct-q4f32_1-MLC">Qwen 2.5 1.5B · balanced</option>
          <option value="Llama-3.2-3B-Instruct-q4f32_1-MLC">Llama 3.2 3B · quality</option>
        </select>
      </label>

      <button
        type="button"
        className="btn primary"
        onClick={() => onLoad(ai.model)}
        disabled={!gpu || busy || ai.status === 'ready'}
      >
        {ai.status === 'loading' ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
        {ai.status === 'ready' ? 'Model loaded on GPU' : 'Load model locally'}
      </button>

      {(ai.status === 'loading' || ai.status === 'generating') && (
        <div className="progress">
          <div className="progress-bar" />
          <span>{ai.progress || 'Thinking locally…'}</span>
        </div>
      )}
      {ai.error && <div className="inline-error">{ai.error}</div>}

      <label className="field">
        <span>Describe a diagram</span>
        <textarea
          rows={4}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          disabled={busy}
        />
      </label>
      <button
        type="button"
        className="btn"
        onClick={() => onGenerate(prompt)}
        disabled={ai.status !== 'ready' || busy}
      >
        <Wand2 size={15} /> Generate with local model
      </button>
      <p className="muted tiny">
        Prompts and outputs never leave the device. The model emits Mermaid text, which the built-in
        parser turns into nodes and connectors.
      </p>
    </div>
  );
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, { doc: null, past: [], future: [] });
  const { doc } = state;
  const [view, setView] = useState('3d');
  const [selectedId, setSelectedId] = useState(null);
  const [selectedLinkId, setSelectedLinkId] = useState(null);
  const [pendingLinkId, setPendingLinkId] = useState(null);
  const [tool, setTool] = useState('select');
  const [connectFrom, setConnectFrom] = useState(null);
  const [playing, setPlaying] = useState(true);
  const [modal, setModal] = useState(null);
  const [present, setPresent] = useState({ active: false, index: 0 });
  const [fitSignal, setFitSignal] = useState(0);
  const [toast, setToast] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [account, setAccount] = useState(() => loadSession());
  const [accountMenu, setAccountMenu] = useState(false);
  const activeUserId = account?.id || null;
  const [collab, setCollab] = useState({ active: false, room: '', status: 'off', peers: 0 });
  const [ai, setAi] = useState({
    status: 'idle',
    progress: '',
    error: '',
    model: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
    output: '',
  });

  const sceneApi = useRef(null);
  const toastTimer = useRef(null);
  const collabRef = useRef({});
  const aiEngineRef = useRef(null);
  const docUserRef = useRef(null);
  const stateRef = useRef(state);
  const collabSyncRef = useRef(false);
  const joinedRef = useRef(false);

  stateRef.current = state;

  const notify = (msg, kind = 'success') => {
    setToast({ msg, kind, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3800);
  };

  const docRef = useRef(doc);
  docRef.current = doc;

  /* ----------------------------- boot ----------------------------- */
  /* Loads only this user's own slot, so two people on one device never share a diagram. */
  useEffect(() => {
    if (!activeUserId) return undefined;
    dispatch({ type: 'reset' });
    let alive = true;
    docUserRef.current = null;
    (async () => {
      const saved = await loadAutosave(activeUserId);
      if (!alive) return;
      if (saved && Array.isArray(saved.nodes)) {
        dispatch({ type: 'replace', doc: saved });
      } else {
        /* A brand-new account starts empty: no demo template, no inherited diagram. */
        dispatch({
          type: 'replace',
          doc: createDoc({ title: 'Untitled flowchart', nodes: [], links: [] }),
        });
      }
      docUserRef.current = activeUserId;
    })();
    return () => {
      alive = false;
    };
  }, [activeUserId]);

  /* --------------------------- autosave --------------------------- */
  useEffect(() => {
    if (!doc || !activeUserId) return undefined;
    /* Never write the previous user's diagram into the slot being loaded now. */
    if (docUserRef.current !== activeUserId) return undefined;
    setSaveState('saving');
    const timer = setTimeout(async () => {
      const result = await saveAutosave(activeUserId, doc);
      setSaveState(result.ok ? 'saved' : 'local');
    }, 550);
    return () => clearTimeout(timer);
  }, [doc, activeUserId]);

  /* --------------------------- collab --------------------------- */
  const stopCollab = async () => {
    const current = collabRef.current;
    if (current?.provider) {
      try {
        current.provider.destroy();
        current.ydoc?.destroy();
      } catch {
        /* nothing to clean */
      }
    }
    collabRef.current = {};
    setCollab({ active: false, room: '', status: 'off', peers: 0 });
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState(null, '', url);
  };

  const startCollab = async (roomName) => {
    const room = String(roomName || '').trim();
    if (!room) {
      notify('Pick a room name first', 'error');
      return;
    }
    try {
      notify('Connecting peers…', 'info');
      if (collabRef.current?.provider) await stopCollab();
      const Y = await import('yjs');
      const { WebrtcProvider } = await import('y-webrtc');
      const ydoc = new Y.Doc();
      const provider = new WebrtcProvider(`prismflow3d-${room}`, ydoc, { maxConns: 24 });
      const map = ydoc.getMap('diagram');
      collabRef.current = { ydoc, provider, map };

      const applyRemote = () => {
        const raw = map.get('json');
        if (!raw) return;
        try {
          const incoming = JSON.parse(raw);
          if (!incoming || !Array.isArray(incoming.nodes)) return;
          collabSyncRef.current = true;
          dispatch({ type: 'replace', doc: incoming, keepHistory: true });
        } catch {
          /* ignore malformed peer payloads */
        }
      };

      map.observe(applyRemote);
      if (!map.get('json') && stateRef.current.doc) {
        map.set('json', JSON.stringify(stateRef.current.doc));
      }
      provider.awareness.setLocalStateField('user', {
        name: 'You',
        color: '#6d8cff',
      });
      provider.awareness.on('change', () => {
        setCollab((prev) => ({
          ...prev,
          peers: Math.max(0, provider.awareness.getStates().size - 1),
        }));
      });
      provider.on('status', (event) => {
        setCollab((prev) => ({ ...prev, status: event.connected ? 'connected' : 'connecting' }));
      });

      setCollab({ active: true, room, status: 'connecting', peers: 0 });
      const url = new URL(window.location.href);
      url.searchParams.set('room', room);
      window.history.replaceState(null, '', url);
      applyRemote();
      notify(`Live room “${room}” open — share the link`);
    } catch (err) {
      notify(`Collaboration failed: ${err.message}`, 'error');
    }
  };

  useEffect(() => {
    if (!collab.active) return;
    const map = collabRef.current.map;
    if (!map || !doc) return;
    if (collabSyncRef.current) {
      collabSyncRef.current = false;
      return;
    }
    const json = JSON.stringify(doc);
    if (map.get('json') !== json) map.set('json', json);
  }, [doc, collab.active]);

  const roomParam = useMemo(
    () => new URLSearchParams(window.location.search).get('room'),
    [],
  );

  useEffect(() => {
    if (doc && roomParam && !joinedRef.current) {
      joinedRef.current = true;
      startCollab(roomParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, roomParam]);

  useEffect(
    () => () => {
      collabRef.current?.provider?.destroy();
    },
    [],
  );

  /* ----------------------------- local AI ----------------------------- */
  const loadModel = async (modelId) => {
    setAi((prev) => ({ ...prev, model: modelId || prev.model, status: 'loading', progress: 'Starting engine…', error: '' }));
    try {
      if (!('gpu' in navigator)) throw new Error('WebGPU is not available in this browser.');
      const webllm = await import('@mlc-ai/web-llm');
      if (aiEngineRef.current) {
        try {
          await aiEngineRef.current.unload();
        } catch {
          /* ignore */
        }
        aiEngineRef.current = null;
      }
      const engine = await webllm.CreateMLCEngine(modelId || ai.model, {
        initProgressCallback: (report) =>
          setAi((prev) => ({ ...prev, progress: report.text || 'Downloading weights…' })),
      });
      aiEngineRef.current = engine;
      setAi((prev) => ({ ...prev, status: 'ready', progress: 'Model ready on your GPU', error: '' }));
      notify('Local model loaded');
    } catch (err) {
      setAi((prev) => ({ ...prev, status: 'error', error: err.message }));
    }
  };

  const generateLocal = async (prompt) => {
    const engine = aiEngineRef.current;
    if (!engine) {
      notify('Load the model first', 'error');
      return;
    }
    setAi((prev) => ({ ...prev, status: 'generating', progress: 'Model is thinking locally…', error: '' }));
    try {
      const completion = await engine.chat.completions.create({
        messages: [
          {
            role: 'system',
            content:
              'Convert the user description into Mermaid flowchart source. Reply with only valid Mermaid code beginning with "graph LR". Use at most 12 nodes. No markdown fences, no commentary.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 600,
      });
      const text = completion?.choices?.[0]?.message?.content || '';
      const cleaned = text.replace(/```[a-z]*/gi, '').replace(/```/g, '').trim();
      const parsed = parseDiagramText(cleaned, 'Local model diagram');
      if (parsed.error) throw new Error(`Model output could not be parsed: ${parsed.error}`);
      applyDoc(layoutDoc(parsed.doc, parsed.doc.direction || 'LR'), 'Diagram generated locally');
      setAi((prev) => ({ ...prev, status: 'ready', progress: 'Model ready on your GPU', output: cleaned }));
      setModal(null);
    } catch (err) {
      setAi((prev) => ({ ...prev, status: 'ready', error: err.message }));
    }
  };

  /* ---------------------------- edit actions ---------------------------- */
  const applyDoc = (next, message) => {
    dispatch({ type: 'commit', doc: next });
    setSelectedId(null);
    setSelectedLinkId(null);
    setConnectFrom(null);
    setFitSignal((s) => s + 1);
    if (message) notify(message);
  };

  const applyImported = (next, message) => applyDoc(next, message);

  useEffect(() => {
    const handler = (event) => {
      const next = event.detail;
      if (!next) return;
      dispatch({ type: 'commit', doc: next });
      setFitSignal((s) => s + 1);
    };
    window.addEventListener('prismflow:load', handler);
    return () => window.removeEventListener('prismflow:load', handler);
  }, []);

  const selected = doc?.nodes.find((n) => n.id === selectedId) || null;
  const selectedLink = doc?.links.find((l) => l.id === selectedLinkId) || null;
  const pendingLink = doc?.links.find((l) => l.id === pendingLinkId) || null;
  const nodeLabel = (id) => doc?.nodes.find((n) => n.id === id)?.label || 'Node';
  const steps = useMemo(() => {
    if (!doc) return [];
    const list = doc.nodes.filter((n) => !n.ghost);
    const vertical = doc.direction === 'TB' || doc.direction === 'BT';
    return [...list]
      .sort((a, b) => (vertical ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y))
      .map((n) => n.id);
  }, [doc]);

  const presentNodeId = present.active ? steps[present.index] : null;
  const presentationProp = present.active
    ? { active: true, index: present.index, nodeId: presentNodeId }
    : { active: false };

  useEffect(() => {
    if (!present.active) return;
    if (presentNodeId) setSelectedId(presentNodeId);
  }, [present.active, presentNodeId]);

  useEffect(() => {
    if (selectedId && doc && !doc.nodes.some((n) => n.id === selectedId)) setSelectedId(null);
  }, [doc, selectedId]);

  const addNode = (type) => {
    if (!doc) return;
    const nodes = doc.nodes;
    const x = nodes.length ? Math.max(...nodes.map((n) => n.x)) + 240 : 0;
    const y = nodes.length ? Math.round(nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length) : 0;
    const node = makeNode({
      type,
      label: `New ${NODE_TYPES[type].label}`,
      x,
      y,
      color: NODE_TYPES[type].color,
    });
    dispatch({ type: 'commit', doc: { ...doc, nodes: [...nodes, node] } });
    setSelectedId(node.id);
    setTool('select');
    setView('2d');
    notify(`${NODE_TYPES[type].label} added`);
  };

  const updateNode = (id, patchValues) => {
    dispatch({
      type: 'patch',
      updater: (current) => ({
        ...current,
        nodes: current.nodes.map((n) => (n.id === id ? { ...n, ...patchValues } : n)),
      }),
    });
  };

  const moveNode = (id, x, y) => {
    dispatch({
      type: 'patch',
      updater: (current) => ({
        ...current,
        nodes: current.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
      }),
    });
  };

  const updateLink = (id, patchValues) => {
    dispatch({
      type: 'patch',
      updater: (current) => ({
        ...current,
        links: current.links.map((l) => (l.id === id ? { ...l, ...patchValues } : l)),
      }),
    });
  };

  const deleteLink = (id) => {
    dispatch({
      type: 'commit',
      updater: (current) => ({ ...current, links: current.links.filter((l) => l.id !== id) }),
    });
    setSelectedLinkId(null);
    notify('Connection removed');
  };

  const deleteNode = (id) => {
    dispatch({
      type: 'commit',
      updater: (current) => ({
        ...current,
        nodes: current.nodes.filter((n) => n.id !== id),
        links: current.links.filter((l) => l.from !== id && l.to !== id),
      }),
    });
    setSelectedId(null);
    if (selectedLink && (selectedLink.from === id || selectedLink.to === id)) {
      setSelectedLinkId(null);
    }
    notify('Node removed');
  };

  const connectNodes = (from, to) => {
    if (!doc) return;
    if (!from || !to || from === to) {
      setConnectFrom(null);
      return;
    }
    if (doc.links.some((l) => l.from === from && l.to === to)) {
      notify('These nodes are already linked', 'info');
      setConnectFrom(null);
      return;
    }
    const link = { id: uid('l'), from, to, label: '' };
    dispatch({ type: 'commit', doc: { ...doc, links: [...doc.links, link] } });
    setConnectFrom(null);
    setSelectedId(null);
    setSelectedLinkId(link.id);
    setPendingLinkId(link.id);
    /* Straight after drawing it, ask what the arrow means. */
    setModal('edge');
  };

  const handleSelect = (id) => {
    if (tool === 'link') {
      if (!connectFrom) {
        setConnectFrom(id);
        notify('Pick the target node', 'info');
      } else {
        connectNodes(connectFrom, id);
      }
      return;
    }
    setSelectedLinkId(null);
    setSelectedId(id);
  };

  const handleSelectLink = (id) => {
    if (tool === 'link') return;
    setSelectedId(null);
    setSelectedLinkId(id);
    /* Narrow screens hide the inspector, so the dialog is the way to edit the text there. */
    if (typeof window !== 'undefined' && window.innerWidth < 880) {
      setPendingLinkId(id);
      setModal('edge');
    }
  };

  const autoLayout = () => {
    if (!doc) return;
    dispatch({ type: 'commit', doc: layoutDoc(doc, doc.direction || 'LR') });
    setFitSignal((s) => s + 1);
    notify('Auto-layout applied');
  };

  const deleteAllNodes = () => {
    if (!doc || !doc.nodes.length) {
      setModal(null);
      notify('Nothing to delete — the canvas is already empty', 'info');
      return;
    }
    const removed = doc.nodes.length;
    setPresent({ active: false, index: 0 });
    setSelectedLinkId(null);
    applyDoc(
      { ...doc, nodes: [], links: [] },
      `Deleted ${removed} node${removed === 1 ? '' : 's'} — Ctrl+Z brings them back`,
    );
    setModal(null);
  };

  const startPresentation = () => {
    if (!steps.length) {
      notify('Add nodes before presenting', 'error');
      return;
    }
    setPresent({ active: true, index: 0 });
    setSelectedId(steps[0]);
  };

  const stepPresentation = (delta) => {
    setPresent((prev) => ({
      ...prev,
      index: Math.min(steps.length - 1, Math.max(0, prev.index + delta)),
    }));
  };

  const loadTemplate = (template) => {
    const next = layoutDoc(templateToDoc(template), template.direction || 'LR');
    applyDoc(next, `“${template.name}” loaded`);
    setModal(null);
  };

  const newBlankDiagram = () => {
    applyDoc(
      createDoc({
        title: 'Untitled workflow',
        nodes: [],
        links: [],
        direction: doc.direction || 'LR',
      }),
      'Blank canvas ready — add elements, paste text or drop in code',
    );
    setView('2d');
    setModal(null);
  };

  /* ----------------------------- account ----------------------------- */
  const handleAuthed = (nextAccount) => {
    saveSession(nextAccount);
    setAccount(nextAccount);
    setAccountMenu(false);
  };

  const signOutNow = async () => {
    setAccountMenu(false);
    if (account && doc) await saveAutosave(account.id, doc);
    clearSession();
    setAccount(null);
  };

  /* ---------------------------- shortcuts ---------------------------- */
  useEffect(() => {
    const onKey = (event) => {
      const tag = event.target?.tagName;
      if (tag && /input|textarea|select/i.test(tag)) return;
      if (modal) {
        if (event.key === 'Escape') setModal(null);
        return;
      }
      if (present.active) {
        if (event.key === 'Escape') setPresent({ active: false, index: 0 });
        if (event.key === 'ArrowRight' || event.key === ' ') {
          event.preventDefault();
          stepPresentation(1);
        }
        if (event.key === 'ArrowLeft') stepPresentation(-1);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        dispatch({ type: 'redo' });
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        deleteNode(selectedId);
        return;
      }
      if (event.key === 'Escape') {
        setConnectFrom(null);
        setSelectedId(null);
        setTool('select');
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!account) {
    return <AuthScreen onAuthed={handleAuthed} />;
  }

  /* Only draw a document that belongs to the signed-in account. While another
     account's diagram is still being replaced, show the boot screen instead. */
  if (!doc || docUserRef.current !== activeUserId) {
    return (
      <div className="boot">
        <div className="boot-mark">P</div>
        <p>Reconstructing your workspace…</p>
      </div>
    );
  }

  const currentStep = present.active ? doc.nodes.find((n) => n.id === presentNodeId) : null;

  return (
    <div className={`app${present.active ? ' presenting' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div className="brand-text">
            <strong>PrismFlow</strong>
            <span>3D diagram studio</span>
          </div>
        </div>

        <input
          className="doc-title"
          value={doc.title}
          onChange={(event) =>
            dispatch({
              type: 'patch',
              updater: (current) => ({ ...current, title: event.target.value }),
            })
          }
          aria-label="Document title"
        />

        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            type="button"
            className={view === '2d' ? 'active' : ''}
            onClick={() => setView('2d')}
          >
            <Layers size={14} /> 2D
          </button>
          <button
            type="button"
            className={view === '3d' ? 'active' : ''}
            onClick={() => setView('3d')}
          >
            <Box size={14} /> 3D
          </button>
        </div>

        <div className="toolbar">
          <button
            type="button"
            className={`icon-btn${tool === 'select' ? ' active' : ''}`}
            title="Select tool (V)"
            aria-label="Select tool"
            onClick={() => {
              setTool('select');
              setConnectFrom(null);
            }}
          >
            <MousePointer2 size={17} />
          </button>
          <button
            type="button"
            className={`icon-btn${tool === 'link' ? ' active' : ''}`}
            title="Connect two nodes"
            aria-label="Connect tool"
            onClick={() => {
              setTool((t) => (t === 'link' ? 'select' : 'link'));
              setConnectFrom(null);
            }}
          >
            <Link2 size={17} />
          </button>
          <span className="divider" />
          <button
            type="button"
            className="icon-btn"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            onClick={() => dispatch({ type: 'undo' })}
            disabled={!state.past.length}
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            onClick={() => dispatch({ type: 'redo' })}
            disabled={!state.future.length}
          >
            <Redo2 size={17} />
          </button>
          <span className="divider" />
          <button type="button" className="icon-btn" title="Auto-layout" aria-label="Auto layout" onClick={autoLayout}>
            <Wand2 size={17} />
          </button>
          <button
            type="button"
            className={`icon-btn${playing ? ' active' : ''}`}
            title="Toggle data flow"
            aria-label="Toggle data flow"
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Presentation mode"
            aria-label="Presentation mode"
            onClick={startPresentation}
          >
            <Presentation size={17} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            title="Delete all nodes"
            aria-label="Delete all nodes"
            onClick={() => setModal('clear')}
            disabled={!doc.nodes.length}
          >
            <Trash2 size={17} />
          </button>
          <span className="divider" />
          <button type="button" className="btn ghost small" onClick={() => setModal('templates')}>
            <LayoutTemplate size={15} /> Templates
          </button>
          <button type="button" className="btn primary small" onClick={() => setModal('export')}>
            <Download size={15} /> Export
          </button>
        </div>

        <div className="user-switch">
          <button
            type="button"
            className="user-chip"
            onClick={() => setAccountMenu((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={accountMenu}
            title="Your account"
          >
            <Users size={14} />
            <span>{account.name}</span>
            <ChevronDown size={13} />
          </button>
          {accountMenu && (
            <>
              <div className="user-backdrop" onClick={() => setAccountMenu(false)} />
              <div className="user-menu" role="menu" aria-label="Account">
                <div className="account-who">
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                </div>
                <button type="button" onClick={signOutNow}>
                  <span>
                    <LogOut size={13} /> Sign out
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="workspace">
        <aside className="panel left">
          <QuickCreate
            doc={doc}
            onApply={(next, message) => {
              applyImported(next, message);
              setView('2d');
            }}
          />

          <section className="panel-section">
            <div className="panel-heading">
              <h3>Add a block</h3>
              <span className="count">{TYPE_KEYS.length} types</span>
            </div>
            <div className="element-grid">
              {TYPE_KEYS.map((type) => (
                <button
                  key={type}
                  type="button"
                  className="element"
                  onClick={() => addNode(type)}
                  title={`Add ${NODE_TYPES[type].label}`}
                >
                  <span className="element-glyph" style={{ color: NODE_TYPES[type].color }}>
                    <Glyph type={type} />
                  </span>
                  <span className="element-name">{NODE_TYPES[type].label}</span>
                  <Plus size={13} className="element-plus" />
                </button>
              ))}
            </div>
            <p className="hint">Click any block to add it to the canvas.</p>
          </section>

          <section className="panel-section">
            <div className="panel-heading">
              <h3>More input</h3>
              <span className="badge offline">local</span>
            </div>
            <button type="button" className="menu-row" onClick={() => setModal('code')}>
              <FileCode2 size={16} />
              <span>
                <strong>Code → flowchart</strong>
                <em>JavaScript, JSON, SQL</em>
              </span>
              <ChevronRight size={15} />
            </button>
            <button type="button" className="menu-row" onClick={() => setModal('ai')}>
              <Sparkles size={16} />
              <span>
                <strong>Local WebLLM</strong>
                <em>Runs on your GPU</em>
              </span>
              <ChevronRight size={15} />
            </button>
          </section>

          <section className="panel-section">
            <div className="panel-heading">
              <h3>Templates</h3>
              <span className="count">offline</span>
            </div>
            <button type="button" className="menu-row" onClick={() => setModal('templates')}>
              <LayoutTemplate size={16} />
              <span>
                <strong>Template gallery</strong>
                <em>{TEMPLATES.length} bundled blueprints</em>
              </span>
              <ChevronRight size={15} />
            </button>
            <div className="template-chips">
              {TEMPLATES.slice(0, 3).map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="chip"
                  onClick={() => loadTemplate(template)}
                >
                  {template.name}
                </button>
              ))}
            </div>
          </section>

          <section className="panel-section">
            <div className="panel-heading">
              <h3>Live</h3>
            </div>
            <button type="button" className="menu-row" onClick={() => setModal('collab')}>
              <Users size={16} />
              <span>
                <strong>P2P collaboration</strong>
                <em>{collab.active ? `Live · ${collab.room}` : 'Keyless rooms over WebRTC'}</em>
              </span>
              <ChevronRight size={15} />
            </button>
            <div className="offline-note">
              <WifiOff size={14} />
              <span>Everything except live rooms works with the network off.</span>
            </div>
          </section>
        </aside>

        <main className="stage">
          {view === '3d' ? (
            <Scene3D
              doc={doc}
              selectedId={selectedId}
              onSelect={handleSelect}
              onMoveNode={moveNode}
              playing={playing}
              presentation={presentationProp}
              fitSignal={fitSignal}
              apiRef={sceneApi}
              tool={tool}
            />
          ) : (
            <Schematic2D
              doc={doc}
              selectedId={selectedId}
              onSelect={handleSelect}
              onMoveNode={moveNode}
              playing={playing}
              presentation={presentationProp}
              tool={tool}
              connectFrom={connectFrom}
              selectedLinkId={selectedLinkId}
              onSelectLink={handleSelectLink}
            />
          )}

          <div className="stage-badges">
            <span className="stage-badge">
              <span className={`live-dot${playing ? ' on' : ''}`} />
              {playing ? 'Flow simulation live' : 'Flow paused'}
            </span>
            <span className="stage-badge">{view === '3d' ? 'Isometric 3D' : 'Flat schematic'}</span>
            {tool === 'link' && (
              <span className="stage-badge accent">
                <Link2 size={12} /> {connectFrom ? 'Select target node' : 'Select source node'}
              </span>
            )}
          </div>

          <button type="button" className="mobile-create btn primary" onClick={() => setModal('quick')}>
            <Wand2 size={15} /> Create diagram
          </button>

          {present.active && (
            <div className="present-hud">
              <div className="present-progress">
                {steps.map((id, i) => (
                  <span key={id} className={i <= present.index ? 'done' : ''} />
                ))}
              </div>
              <div className="present-card">
                <span className="present-type">
                  {NODE_TYPES[currentStep?.type]?.label || 'Node'} · step {present.index + 1} of{' '}
                  {steps.length}
                </span>
                <strong>{currentStep?.label || '—'}</strong>
              </div>
              <div className="present-controls">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => stepPresentation(-1)}
                  disabled={present.index === 0}
                  aria-label="Previous step"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => stepPresentation(1)}
                  disabled={present.index >= steps.length - 1}
                  aria-label="Next step"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => setPresent({ active: false, index: 0 })}
                >
                  Exit
                </button>
              </div>
            </div>
          )}
        </main>

        <aside className="panel inspector">
          {selectedLink ? (
            <>
              <div className="panel-heading">
                <h3>Connection</h3>
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={() => setSelectedLinkId(null)}
                  aria-label="Close connection inspector"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="edge-preview">
                <span>{nodeLabel(selectedLink.from)}</span>
                <ArrowRight size={13} />
                <span>{nodeLabel(selectedLink.to)}</span>
              </div>

              <label className="field">
                <span>Text on the arrow</span>
                <input
                  value={selectedLink.label || ''}
                  maxLength={28}
                  placeholder="e.g. is a, then, teaches"
                  onChange={(event) => updateLink(selectedLink.id, { label: event.target.value })}
                />
              </label>

              <div className="edge-suggestions">
                {EDGE_SUGGESTIONS.map((word) => (
                  <button
                    key={word}
                    type="button"
                    onClick={() => updateLink(selectedLink.id, { label: word })}
                  >
                    {word}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn danger small full"
                onClick={() => deleteLink(selectedLink.id)}
              >
                <Trash2 size={14} /> Delete connection
              </button>
            </>
          ) : selected ? (
            <>
              <div className="panel-heading">
                <h3>Inspector</h3>
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close inspector"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="node-preview" style={{ borderColor: `${selected.color}66` }}>
                <span className="node-preview-glyph" style={{ color: selected.color }}>
                  <Glyph type={selected.type} size={22} />
                </span>
                <div>
                  <strong>{selected.label}</strong>
                  <span>{NODE_TYPES[selected.type]?.label}</span>
                </div>
              </div>

              <label className="field">
                <span>Label</span>
                <input
                  value={selected.label}
                  onChange={(event) => updateNode(selected.id, { label: event.target.value })}
                />
              </label>

              <label className="field">
                <span>Element type</span>
                <select
                  value={selected.type}
                  onChange={(event) => {
                    const type = event.target.value;
                    updateNode(selected.id, { type, color: NODE_TYPES[type].color });
                  }}
                >
                  {TYPE_KEYS.map((type) => (
                    <option key={type} value={type}>
                      {NODE_TYPES[type].label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field">
                <span>Accent</span>
                <div className="swatches">
                  {Object.values(NODE_TYPES).map((type) => (
                    <button
                      key={type.color}
                      type="button"
                      className={selected.color === type.color ? 'swatch active' : 'swatch'}
                      style={{ background: type.color }}
                      aria-label={`Use ${type.label} color`}
                      onClick={() => updateNode(selected.id, { color: type.color })}
                    />
                  ))}
                </div>
              </div>

              <div className="metric-row">
                <div>
                  <span>Position</span>
                  <strong>
                    {Math.round(selected.x)}, {Math.round(selected.y)}
                  </strong>
                </div>
                <div>
                  <span>Connections</span>
                  <strong>
                    {doc.links.filter((l) => l.from === selected.id || l.to === selected.id).length}
                  </strong>
                </div>
              </div>

              <button type="button" className="btn ghost small full" onClick={() => setTool(tool === 'link' ? 'select' : 'link')}>
                <Link2 size={14} /> {tool === 'link' ? 'Cancel connecting' : 'Connect from this node'}
              </button>
              <button type="button" className="btn danger small full" onClick={() => deleteNode(selected.id)}>
                <Trash2 size={14} /> Delete node
              </button>
            </>
          ) : (
            <>
              <div className="panel-heading">
                <h3>Document</h3>
                <span className="badge offline">local</span>
              </div>

              <label className="field">
                <span>Title</span>
                <input
                  value={doc.title}
                  onChange={(event) =>
                    dispatch({
                      type: 'patch',
                      updater: (current) => ({ ...current, title: event.target.value }),
                    })
                  }
                />
              </label>

              <label className="field">
                <span>Layout direction</span>
                <select
                  value={doc.direction || 'LR'}
                  onChange={(event) => {
                    const direction = event.target.value;
                    dispatch({ type: 'commit', doc: layoutDoc(doc, direction) });
                    setFitSignal((s) => s + 1);
                  }}
                >
                  {Object.entries(DIRECTION_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <button type="button" className="btn ghost small full" onClick={autoLayout}>
                <Wand2 size={14} /> Untangle with auto-layout
              </button>

              <div className="metric-row">
                <div>
                  <span>Nodes</span>
                  <strong>{doc.nodes.length}</strong>
                </div>
                <div>
                  <span>Links</span>
                  <strong>{doc.links.length}</strong>
                </div>
                <div>
                  <span>Steps</span>
                  <strong>{steps.length}</strong>
                </div>
              </div>

              <button type="button" className="btn ghost small full" onClick={startPresentation}>
                <Presentation size={14} /> Present walkthrough
              </button>
              <button type="button" className="btn ghost small full" onClick={() => setModal('text')}>
                <FileText size={14} /> Generate from text
              </button>
              <button type="button" className="btn ghost small full" onClick={newBlankDiagram}>
                <Plus size={14} /> New blank diagram
              </button>
              <button
                type="button"
                className="btn ghost small full"
                onClick={() => setModal('clear')}
                disabled={!doc.nodes.length}
              >
                <Trash2 size={14} /> Delete all nodes
              </button>

              <div className="storage-card">
                <HardDrive size={15} />
                <div>
                  <strong>Autosaved for {account.name}</strong>
                  <span>
                    Your account only · {saveState === 'saving' ? 'saving…' : 'up to date'}
                  </span>
                </div>
              </div>

              <div className="stat-note">
                <span className="status-dot connected" />
                <span>Zero login · zero cloud · {doc.nodes.length} procedural meshes available in 3D</span>
              </div>
            </>
          )}
        </aside>
      </div>

      <footer className="statusbar">
        <div className="status-left">
          <span>
            {doc.nodes.length} {doc.nodes.length === 1 ? 'node' : 'nodes'}
          </span>
          <span>
            {doc.links.length} {doc.links.length === 1 ? 'connection' : 'connections'}
          </span>
          <span>{DIRECTION_LABEL[doc.direction || 'LR']}</span>
        </div>
        <div className="status-right">
          {collab.active && (
            <span className="status-chip">
              <Users size={12} /> Live room · {collab.peers} peer{collab.peers === 1 ? '' : 's'}
            </span>
          )}
          <span className="status-chip">
            <Users size={12} /> {account.name} · own diagrams
          </span>
          <span className="status-chip">
            <span className={`save-dot ${saveState}`} />
            {saveState === 'saving' ? 'Autosaving…' : saveState === 'local' ? 'Saved locally' : 'All changes saved'}
          </span>
          <span className="status-chip hint">Space to pause · Ctrl+Z undo</span>
        </div>
      </footer>

      {modal === 'templates' && (
        <Modal
          title="Offline template gallery"
          subtitle="Bundled JSON blueprints, or start blank and build any workflow yourself."
          onClose={() => setModal(null)}
          wide
        >
          <div className="template-grid">
            <button type="button" className="template-card blank-card" onClick={newBlankDiagram}>
              <div className="template-thumb blank-thumb">
                <span>Blank</span>
                <Plus size={22} />
              </div>
              <div className="template-meta">
                <strong>Blank workflow</strong>
                <em>No preset structure — build any process from elements, text or code.</em>
                <span>0 nodes · your own rules</span>
              </div>
            </button>
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className="template-card"
                onClick={() => loadTemplate(template)}
              >
                <div className="template-thumb" data-category={template.category}>
                  <span>{template.category}</span>
                  <div className="mini-nodes">
                    {template.nodes.slice(0, 6).map(([key, type], i) => (
                      <i
                        key={key}
                        style={{
                          background: NODE_TYPES[type]?.color || '#6d8cff',
                          left: `${8 + (i % 3) * 30}%`,
                          top: `${18 + Math.floor(i / 3) * 38}%`,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div className="template-meta">
                  <strong>{template.name}</strong>
                  <em>{template.description}</em>
                  <span>
                    {template.nodes.length} nodes · {template.links.length} links
                  </span>
                </div>
              </button>
            ))}
          </div>
        </Modal>
      )}

      {modal === 'edge' && pendingLink && (
        <Modal
          title="Write on the arrow"
          subtitle={`${nodeLabel(pendingLink.from)} → ${nodeLabel(pendingLink.to)}`}
          onClose={() => setModal(null)}
        >
          <div className="stack">
            <label className="field">
              <span>Text on the connection</span>
              <input
                value={pendingLink.label || ''}
                onChange={(event) => updateLink(pendingLink.id, { label: event.target.value })}
                placeholder="e.g. is a, then, teaches"
                maxLength={28}
                autoFocus
              />
            </label>

            <div className="edge-suggestions">
              {EDGE_SUGGESTIONS.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => updateLink(pendingLink.id, { label: word })}
                >
                  {word}
                </button>
              ))}
            </div>

            <p className="muted tiny">
              Leave it empty for a plain arrow. You can change or remove it later by clicking the
              arrow on the canvas.
            </p>

            <button type="button" className="btn primary full" onClick={() => setModal(null)}>
              <Check size={15} /> Done
            </button>
          </div>
        </Modal>
      )}

      {modal === 'clear' && (
        <Modal
          title="Delete all nodes?"
          subtitle={`This removes all ${doc.nodes.length} node${doc.nodes.length === 1 ? '' : 's'} and ${doc.links.length} connection${doc.links.length === 1 ? '' : 's'}.`}
          onClose={() => setModal(null)}
        >
          <div className="stack">
            <p className="muted">
              The title, layout direction and settings stay. Nothing is deleted from this device —
              Ctrl+Z undoes it right away.
            </p>
            <div className="row-gap">
              <button type="button" className="btn ghost" onClick={() => setModal(null)}>
                Keep them
              </button>
              <button type="button" className="btn danger" onClick={deleteAllNodes}>
                <Trash2 size={15} /> Delete all nodes
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'quick' && (
        <Modal
          title="Create a diagram"
          subtitle="Add a step, press Add, and the arrows connect by themselves."
          onClose={() => setModal(null)}
        >
          <QuickCreate
            doc={doc}
            autoFocus
            onApply={(next, message) => {
              applyImported(next, message);
              setView('2d');
              setModal(null);
            }}
          />
        </Modal>
      )}

      {modal === 'text' && (
        <Modal
          title="Text to diagram"
          subtitle="The built-in rule parser turns structured text into a real diagram."
          onClose={() => setModal(null)}
          wide
        >
          <TextImportPanel
            doc={doc}
            onApply={(next, message) => {
              applyImported(next, message);
              setModal(null);
            }}
          />
        </Modal>
      )}

      {modal === 'code' && (
        <Modal
          title="Code to flowchart"
          subtitle="Parsed on your device with Acorn — nothing is uploaded."
          onClose={() => setModal(null)}
          wide
        >
          <CodeImportPanel
            onApply={(next, message) => {
              applyImported(next, message);
              setModal(null);
            }}
          />
        </Modal>
      )}

      {modal === 'export' && (
        <Modal
          title="Download & export"
          subtitle="Every format is produced client-side."
          onClose={() => setModal(null)}
          wide
        >
          <ExportPanel doc={doc} view={view} setView={setView} sceneApi={sceneApi} toast={notify} />
        </Modal>
      )}

      {modal === 'collab' && (
        <Modal
          title="Peer-to-peer collaboration"
          subtitle="Yjs over WebRTC with a shareable room link."
          onClose={() => setModal(null)}
        >
          <CollabPanel collab={collab} onStart={startCollab} onStop={stopCollab} toast={notify} />
        </Modal>
      )}

      {modal === 'ai' && (
        <Modal
          title="Local WebLLM"
          subtitle="Optional GPU inference with WebGPU — no API key, no cloud call."
          onClose={() => setModal(null)}
        >
          <LocalAIPanel ai={ai} onLoad={loadModel} onGenerate={generateLocal} />
        </Modal>
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.kind === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
