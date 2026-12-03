export const NODE_W = 190;
export const NODE_H = 84;

export const NODE_TYPES = {
  server: { label: 'Server', color: '#6d8cff', blurb: 'Compute' },
  database: { label: 'Database', color: '#3ecfa0', blurb: 'Storage' },
  api: { label: 'API', color: '#b47cff', blurb: 'Gateway' },
  node: { label: 'Node', color: '#ffb45c', blurb: 'Generic' },
  gear: { label: 'Process', color: '#ff8a5c', blurb: 'Mechanism' },
  cloud: { label: 'Cloud', color: '#7cd0ff', blurb: 'Network' },
  user: { label: 'User', color: '#ff7c9e', blurb: 'Actor' },
  queue: { label: 'Queue', color: '#c8d05c', blurb: 'Buffer' },
  decision: { label: 'Decision', color: '#f2d05c', blurb: 'Branch' },
};

export const TYPE_KEYS = Object.keys(NODE_TYPES);

export const PALETTE = [
  '#6d8cff',
  '#3ecfa0',
  '#b47cff',
  '#ffb45c',
  '#ff8a5c',
  '#7cd0ff',
  '#ff7c9e',
  '#c8d05c',
  '#f2d05c',
];

let seq = 0;
export function uid(prefix = 'n') {
  seq += 1;
  return `${prefix}_${Date.now().toString(36).slice(-4)}${seq.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 5)}`;
}

export function inferType(text = '') {
  const s = String(text).toLowerCase();
  if (/(database|postgres|mysql|sqlite|warehouse|bucket|storage|redis|store)/.test(s)) return 'database';
  if (/(queue|kafka|topic|buffer|stream|rabbit)/.test(s)) return 'queue';
  if (/(decision|approve|reject|valid\?|if |gate|check\?|review)/.test(s)) return 'decision';
  if (/(user|customer|client|actor|person|team|visitor)/.test(s)) return 'user';
  if (/(cloud|cdn|network|internet|aws|azure|external)/.test(s)) return 'cloud';
  if (/(api|gateway|endpoint|rest|graphql|webhook)/.test(s)) return 'api';
  if (/(server|service|worker|backend|frontend|container|lambda|host)/.test(s)) return 'server';
  if (/(process|pipeline|job|worker|etl|transform|build|deploy|compute|engine|gear)/.test(s)) return 'gear';
  return 'node';
}

export function makeNode({ id, type, label, x = 0, y = 0, color, ghost = false }) {
  const t = type || inferType(label);
  return {
    id: id || uid(),
    type: NODE_TYPES[t] ? t : 'node',
    label: label || 'Untitled',
    x,
    y,
    color: color || NODE_TYPES[t]?.color || NODE_TYPES.node.color,
    ...(ghost ? { ghost: true } : {}),
  };
}

export function createDoc({ title = 'Untitled diagram', nodes = [], links = [], direction = 'LR' } = {}) {
  return {
    id: uid('doc'),
    version: 1,
    title,
    direction,
    nodes,
    links,
    updatedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Bundled offline templates                                          */
/* ------------------------------------------------------------------ */

const T = (from, to, label) => ({ from, to, label });

export const TEMPLATES = [
  {
    id: 'checkout-architecture',
    name: 'Checkout Architecture',
    category: 'Software',
    description: 'Edge to database request path with async events and caching.',
    direction: 'LR',
    title: 'Checkout Service Architecture',
    nodes: [
      ['web', 'user', 'Web Client'],
      ['cdn', 'cloud', 'Edge CDN'],
      ['gw', 'api', 'API Gateway'],
      ['auth', 'server', 'Auth Service'],
      ['orders', 'server', 'Order Service'],
      ['pay', 'server', 'Payment Service'],
      ['events', 'queue', 'Event Bus'],
      ['pg', 'database', 'Postgres'],
      ['redis', 'database', 'Redis Cache'],
      ['mail', 'gear', 'Notification Worker'],
    ],
    links: [
      T('web', 'cdn'),
      T('cdn', 'gw'),
      T('gw', 'auth', 'verify'),
      T('gw', 'orders', 'create'),
      T('orders', 'pay', 'charge'),
      T('orders', 'events', 'emit'),
      T('orders', 'pg', 'read/write'),
      T('auth', 'redis', 'sessions'),
      T('events', 'mail', 'consume'),
    ],
  },
  {
    id: 'cicd',
    name: 'CI/CD Pipeline',
    category: 'Software',
    description: 'Commit through deploy with a quality gate and rollback loop.',
    direction: 'LR',
    title: 'Release Pipeline',
    nodes: [
      ['commit', 'user', 'Commit'],
      ['build', 'gear', 'Build'],
      ['verify', 'server', 'Lint + Test'],
      ['gate', 'decision', 'Green?'],
      ['deploy', 'cloud', 'Deploy'],
      ['observe', 'server', 'Monitor'],
      ['rollback', 'gear', 'Rollback'],
      ['notify', 'queue', 'Notify'],
    ],
    links: [
      T('commit', 'build'),
      T('build', 'verify'),
      T('verify', 'gate'),
      T('gate', 'deploy', 'yes'),
      T('gate', 'commit', 'no'),
      T('deploy', 'observe'),
      T('observe', 'rollback', 'alert'),
      T('rollback', 'commit'),
      T('deploy', 'notify'),
    ],
  },
  {
    id: 'onboarding',
    name: 'Customer Onboarding',
    category: 'Business',
    description: 'Signup funnel with verification, KYC review and activation.',
    direction: 'LR',
    title: 'Customer Onboarding Flow',
    nodes: [
      ['signup', 'user', 'Sign up'],
      ['verify', 'gear', 'Verify email'],
      ['kyc', 'decision', 'KYC pass?'],
      ['manual', 'server', 'Manual review'],
      ['reject', 'queue', 'Rejected'],
      ['setup', 'gear', 'Workspace setup'],
      ['first', 'node', 'First project'],
      ['done', 'user', 'Activated'],
    ],
    links: [
      T('signup', 'verify'),
      T('verify', 'kyc'),
      T('kyc', 'setup', 'yes'),
      T('kyc', 'manual', 'maybe'),
      T('manual', 'setup', 'approved'),
      T('manual', 'reject', 'declined'),
      T('setup', 'first'),
      T('first', 'done'),
    ],
  },
  {
    id: 'launch-map',
    name: 'Product Launch Mind Map',
    category: 'Mind map',
    description: 'One launch plan radiating into five workstreams.',
    direction: 'LR',
    title: 'Product Launch Plan',
    nodes: [
      ['root', 'gear', 'Launch Plan'],
      ['aud', 'user', 'Audience'],
      ['beta', 'node', 'Beta cohort'],
      ['ent', 'node', 'Enterprise'],
      ['price', 'database', 'Pricing'],
      ['free', 'node', 'Free tier'],
      ['pro', 'node', 'Pro seats'],
      ['channel', 'cloud', 'Channels'],
      ['content', 'server', 'Content'],
      ['ads', 'cloud', 'Paid ads'],
      ['time', 'queue', 'Timeline'],
      ['q3', 'node', 'Q3 beta'],
      ['q4', 'node', 'Q4 GA'],
    ],
    links: [
      T('root', 'aud'),
      T('aud', 'beta'),
      T('aud', 'ent'),
      T('root', 'price'),
      T('price', 'free'),
      T('price', 'pro'),
      T('root', 'channel'),
      T('channel', 'content'),
      T('channel', 'ads'),
      T('root', 'time'),
      T('time', 'q3'),
      T('time', 'q4'),
    ],
  },
  {
    id: 'water-cycle',
    name: 'Water Cycle',
    category: 'Education',
    description: 'A circular earth-science model, ideal for classroom explainers.',
    direction: 'LR',
    title: 'The Water Cycle',
    nodes: [
      ['sun', 'user', 'Solar Energy'],
      ['evap', 'gear', 'Evaporation'],
      ['cond', 'cloud', 'Condensation'],
      ['precip', 'node', 'Precipitation'],
      ['runoff', 'queue', 'Runoff'],
      ['ocean', 'database', 'Ocean Store'],
      ['plants', 'server', 'Transpiration'],
    ],
    links: [
      T('sun', 'evap'),
      T('evap', 'cond'),
      T('cond', 'precip'),
      T('precip', 'runoff'),
      T('runoff', 'ocean'),
      T('ocean', 'evap'),
      T('plants', 'cond'),
    ],
  },
  {
    id: 'supply-chain',
    name: 'Supply Chain Network',
    category: 'Business',
    description: 'Supplier to customer with distribution and inventory nodes.',
    direction: 'LR',
    title: 'Global Supply Chain',
    nodes: [
      ['supplier', 'server', 'Supplier'],
      ['factory', 'gear', 'Factory'],
      ['warehouse', 'database', 'Warehouse'],
      ['freight', 'cloud', 'Freight'],
      ['distributor', 'queue', 'Distributor'],
      ['retail', 'server', 'Retail'],
      ['customer', 'user', 'Customer'],
      ['returns', 'gear', 'Returns'],
    ],
    links: [
      T('supplier', 'factory', 'raw goods'),
      T('factory', 'warehouse'),
      T('warehouse', 'freight'),
      T('freight', 'distributor'),
      T('distributor', 'retail'),
      T('retail', 'customer'),
      T('customer', 'returns'),
      T('returns', 'warehouse', 'restock'),
    ],
  },
  {
    id: 'data-platform',
    name: 'Data Platform',
    category: 'Software',
    description: 'Sources through ingestion into warehouse, BI and ML consumers.',
    direction: 'LR',
    title: 'Analytics Data Platform',
    nodes: [
      ['apps', 'server', 'Product apps'],
      ['crm', 'database', 'CRM'],
      ['events', 'queue', 'Event Stream'],
      ['ingest', 'gear', 'Ingestion'],
      ['lake', 'database', 'Data Lake'],
      ['dbt', 'gear', 'Transform'],
      ['wh', 'database', 'Warehouse'],
      ['bi', 'server', 'BI Dashboards'],
      ['ml', 'api', 'ML Features'],
    ],
    links: [
      T('apps', 'events'),
      T('crm', 'ingest'),
      T('events', 'ingest'),
      T('ingest', 'lake'),
      T('lake', 'dbt'),
      T('dbt', 'wh'),
      T('wh', 'bi'),
      T('wh', 'ml'),
    ],
  },
  {
    id: 'product-breakdown',
    name: 'Product Breakdown',
    category: 'Product',
    description: 'Exploded hardware bill of materials with firmware and packaging.',
    direction: 'LR',
    title: 'Product Breakdown Structure',
    nodes: [
      ['device', 'gear', 'Prism One'],
      ['chassis', 'node', 'Chassis'],
      ['shell', 'node', 'Aluminium shell'],
      ['buttons', 'node', 'Buttons'],
      ['electronics', 'server', 'Electronics'],
      ['board', 'server', 'Main board'],
      ['battery', 'database', 'Battery'],
      ['firmware', 'api', 'Firmware'],
      ['os', 'gear', 'Runtime OS'],
      ['pack', 'cloud', 'Packaging'],
    ],
    links: [
      T('device', 'chassis'),
      T('chassis', 'shell'),
      T('chassis', 'buttons'),
      T('device', 'electronics'),
      T('electronics', 'board'),
      T('electronics', 'battery'),
      T('device', 'firmware'),
      T('firmware', 'os'),
      T('device', 'pack'),
    ],
  },
];

export function templateToDoc(template) {
  const idMap = new Map();
  const nodes = template.nodes.map(([key, type, label], i) => {
    const n = makeNode({ type, label, x: 0, y: i * 40 });
    idMap.set(key, n.id);
    return n;
  });
  const links = template.links.map((l) => ({
    id: uid('l'),
    from: idMap.get(l.from),
    to: idMap.get(l.to),
    label: l.label || '',
  }));
  return createDoc({
    title: template.title,
    nodes,
    links,
    direction: template.direction || 'LR',
  });
}

export const SAMPLE_TEXT = `graph LR
  user[Customer] --> web(Web App)
  web --> api(API Gateway)
  api --> auth{Auth ok?}
  auth -->|yes| orders[Order Service]
  auth -->|no| login[Re-auth]
  orders --> db[(Postgres)]
  orders --> queue>Event Bus]
  queue --> worker[Email Worker]
  worker --> user`;
