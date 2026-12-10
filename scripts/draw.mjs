// Draws the picture of the README: images/scatter.svg.
//
//   npm run draw
//
// The config is fixed, so the picture is the same on every run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { rootid } from '../dist/index.js';

const ids = rootid('rootid1.ue9jy5b.ax09gbw');
const COUNT = 600;

const C = { surface: '#12161d', panel: '#1a202a', grid: '#262d38', text: '#eef1f5', dim: '#9aa4b2', mark: '#338ced' };
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const W = 1040;
const H = 520;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, s, { size = 16, fill = C.text, weight = 400, anchor = 'start', font = SANS } = {}) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;

// An ID read back as a number, as a share of the highest ID of the config.
const share = (id) => {
  let value = 0n;
  for (const char of id) value = value * 64n + BigInt(ids.alphabet.indexOf(char));
  return Number(value) / Number(ids.capacity + 2n);
};

let body =
  text(40, 52, 'Counters in, scattered IDs out', { size: 26, weight: 700 }) +
  text(40, 80, `The first ${COUNT} counters of one config. No ID repeats, and each one leads back to its counter.`, {
    size: 16,
    fill: C.dim,
  });

// the list
const listX = 40;
body += `<rect x="${listX}" y="112" width="250" height="${H - 152}" rx="12" fill="${C.panel}"/>`;
body += text(listX + 24, 146, 'counter', { size: 13, fill: C.dim });
body += text(listX + 226, 146, 'ID', { size: 13, fill: C.dim, anchor: 'end' });
for (let row = 0; row < 10; row += 1) {
  const y = 180 + row * 30;
  body += text(listX + 24, y, row + 1, { size: 17, font: MONO, fill: C.dim });
  body += text(listX + 226, y, ids.encode(row + 1), { size: 17, font: MONO, weight: 700, anchor: 'end' });
}

// the scatter
const plot = { left: 372, right: W - 40, top: 120, bottom: H - 76 };
const X = (counter) => plot.left + ((counter - 1) / (COUNT - 1)) * (plot.right - plot.left);
const Y = (value) => plot.bottom - value * (plot.bottom - plot.top);
for (const level of [0, 0.25, 0.5, 0.75, 1]) {
  body += `<line x1="${plot.left}" x2="${plot.right}" y1="${Y(level)}" y2="${Y(level)}" stroke="${C.grid}" stroke-width="1"/>`;
}
body += text(plot.left - 12, Y(0) + 5, 'lowest', { size: 13, fill: C.dim, anchor: 'end' });
body += text(plot.left - 12, Y(1) + 5, 'highest', { size: 13, fill: C.dim, anchor: 'end' });
body += `<line x1="${plot.left}" x2="${plot.right}" y1="${plot.bottom}" y2="${plot.bottom}" stroke="${C.dim}" stroke-width="1"/>`;
for (const counter of [1, 100, 200, 300, 400, 500, 600]) {
  body += `<line x1="${X(counter)}" x2="${X(counter)}" y1="${plot.bottom}" y2="${plot.bottom + 6}" stroke="${C.dim}" stroke-width="1"/>`;
  body += text(X(counter), plot.bottom + 26, counter, { size: 14, fill: C.dim, anchor: 'middle' });
}
body += text((plot.left + plot.right) / 2, plot.bottom + 54, 'counter', { size: 15, fill: C.dim, anchor: 'middle' });
body += text(
  plot.left,
  plot.top - 16,
  'each dot is one ID, placed by its value between the lowest and the highest ID of the config',
  { size: 14, fill: C.dim }
);
for (let counter = 1; counter <= COUNT; counter += 1) {
  body += `<circle cx="${X(counter).toFixed(1)}" cy="${Y(share(ids.encode(counter))).toFixed(1)}" r="2.6" fill="${C.mark}"/>`;
}

const title = `The first ${COUNT} counters of a rootid config and their IDs: the IDs are scattered over the whole range.`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<rect width="${W}" height="${H}" rx="18" fill="${C.surface}"/>
${body}
</svg>
`;
mkdirSync(new URL('../images/', import.meta.url), { recursive: true });
writeFileSync(new URL('../images/scatter.svg', import.meta.url), svg);
console.log('images/scatter.svg');
