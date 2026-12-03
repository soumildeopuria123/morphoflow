/* Inline SVG glyphs for the 2D schematic and the SVG/PNG/PDF exporters. */
const ICONS = {
  server: `
    <rect x="4" y="3" width="16" height="6" rx="1.4"/>
    <rect x="4" y="12" width="16" height="6" rx="1.4"/>
    <path d="M7 6h.01M7 15h.01M10 6h6M10 15h6"/>`,
  database: `
    <ellipse cx="12" cy="5.5" rx="7" ry="2.6"/>
    <path d="M5 5.5v6c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-6"/>
    <path d="M5 11.5v6c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-6"/>`,
  api: `
    <path d="M12 2.6l8 4.7v9.4l-8 4.7-8-4.7V7.3z"/>
    <path d="M8.4 9.6l-2 2.4 2 2.4M15.6 9.6l2 2.4-2 2.4M13 8.4l-2 7.2"/>`,
  node: `
    <circle cx="12" cy="12" r="8.4"/>
    <circle cx="12" cy="12" r="2.4"/>
    <path d="M12 3.6v6M12 14.4v6M3.6 12h6M14.4 12h6"/>`,
  gear: `
    <circle cx="12" cy="12" r="3.1"/>
    <path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/>
    <circle cx="12" cy="12" r="8.3" stroke-dasharray="2.2 3.1"/>`,
  cloud: `
    <path d="M7 18.2a4.2 4.2 0 01-.6-8.36A5.6 5.6 0 0117.2 9.1a4.4 4.4 0 01-.4 9.1z"/>
    <path d="M9.6 12.2h4.8M12 9.8v4.8"/>`,
  user: `
    <circle cx="12" cy="8" r="3.6"/>
    <path d="M4.8 20.2c.4-4 3.4-6.2 7.2-6.2s6.8 2.2 7.2 6.2"/>
    <path d="M12 2.4v1.2"/>`,
  queue: `
    <rect x="3.2" y="9.2" width="3.4" height="5.6" rx="1"/>
    <rect x="8.3" y="7.4" width="3.4" height="9.2" rx="1"/>
    <rect x="13.4" y="5.6" width="3.4" height="12.8" rx="1"/>
    <path d="M18.6 6.6l1.8 5.4-1.8 5.4"/>`,
  decision: `
    <path d="M12 3.2l8.8 8.8-8.8 8.8L3.2 12z"/>
    <path d="M9.2 9.6c0-1.6 1.2-2.4 2.8-2.4 1.7 0 2.9 1 2.9 2.5 0 2.2-2.9 2-2.9 4.2"/>
    <path d="M12 17.3h.01"/>`,
};

export function svgIcon(type) {
  return ICONS[type] || ICONS.node;
}

export function iconMarkup(type, x, y, size, color) {
  return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${svgIcon(
    type,
  )}</g>`;
}
