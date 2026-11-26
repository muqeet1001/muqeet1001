const themes = {
  light: {
    bg: '#fbf6ee', panel: '#fffaf3', line: '#27231f', ink: '#22201c', muted: '#5d554d',
    accent: '#ff5a36', tint: '#ffd3cf', dots: '#dfd3c5', shadow: '#22201c', accentInk: '#241912',
    cards: ['#cfe6ff', '#d6f2dc', '#ffe1b8', '#e7defc', '#cdeff0', '#ffd3cf'],
    levels: ['#e9ded1', '#d6f2dc', '#82d8a6', '#2fbf71', '#206943'],
  },
  dark: {
    bg: '#15172b', panel: '#1e2036', line: '#0a0b18', ink: '#f3f1ff', muted: '#d0cee4',
    accent: '#ff7c59', tint: '#7a2f3b', dots: '#333651', shadow: '#0a0b18', accentInk: '#20120d',
    cards: ['#24477a', '#245642', '#744916', '#4a3a80', '#16505c', '#7a2f3b'],
    levels: ['#303447', '#214b38', '#327350', '#46ab72', '#8ae0a7'],
  },
};

const dayMs = 86_400_000;
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
export const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const number = new Intl.NumberFormat('en-US');
export const quantity = (value, unit) => `${number.format(value)} ${unit}${value === 1 ? '' : 's'}`;
export const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function text(x, y, content, size, color, weight = 400, anchor = 'start') {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${escape(content)}</text>`;
}

function box(x, y, width, height, fill, border = 'none', radius = 12, strokeWidth = 1) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" stroke="${border}" stroke-width="${strokeWidth}"/>`;
}

function raised(x, y, width, height, fill, palette, radius = 12, offset = 3) {
  return box(x + offset, y + offset, width, height, palette.shadow, 'none', radius) +
    box(x, y, width, height, fill, palette.line, radius, 1.7);
}

function frame(width, height, title, palette, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<defs><pattern id="paper" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r=".85" fill="${palette.dots}"/></pattern></defs>
${box(1, 1, width - 2, height - 2, palette.bg, palette.line, 17, 2)}
${box(2, 2, width - 4, height - 4, 'url(#paper)', 'none', 16)}
<g font-family="system-ui, Segoe UI, sans-serif">${body}</g>
</svg>\n`;
}

function lines(value, max) {
  const result = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    if (line && line.length + word.length + 1 > max) {
      result.push(line);
      line = '';
    }
    line += line ? ` ${word}` : word;
  }
  if (line) result.push(line);
  return result;
}

function paragraph(x, y, value, max, size, color) {
  return lines(value, max).map((line, i) => text(x, y + i * (size + 6), line, size, color)).join('');
}

export const variants = Object.entries(themes).flatMap(([theme, palette]) =>
  [false, true].map((mobile) => ({ theme, palette, mobile, suffix: `${mobile ? 'phone-' : ''}${theme}` })));

export function hero(config, portrait, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const height = mobile ? 191 : 222;
  const photo = mobile ? { x: 272, y: 26, w: 91, h: 110 } : { x: 592, y: 21, w: 143, h: 172 };
  const inset = 5;
  const caption = `Hi, I’m ${config.name}. ${config.headline}`;
  return frame(width, height, caption, p, `
    ${box(20, mobile ? 83 : 96, mobile ? 211 : 416, mobile ? 13 : 18, p.tint, 'none', 5)}
    ${text(22, mobile ? 45 : 49, `@${config.username}`, mobile ? 13 : 15, p.muted, 700)}
    ${text(19, mobile ? 93 : 108, `Hi, I’m ${config.name}`, mobile ? 33 : 55, p.ink, 800)}
    ${raised(21, mobile ? 111 : 128, mobile ? 158 : 193, 28, p.cards[0], p, 8, 2.5)}
    ${text(33, mobile ? 130 : 147, config.role, mobile ? 13 : 15, p.ink, 700)}
    ${text(22, height - 24, config.headline, mobile ? 13 : 16, p.muted)}
    ${box(photo.x + 7, photo.y + 7, photo.w, photo.h, p.accent, p.line, 16, 1.6)}
    ${box(photo.x, photo.y, photo.w, photo.h, p.panel, p.line, 16, 2.3)}
    <clipPath id="portrait"><rect x="${photo.x + inset}" y="${photo.y + inset}" width="${photo.w - 2 * inset}" height="${photo.h - 2 * inset}" rx="11"/></clipPath>
    <image x="${photo.x + inset}" y="${photo.y + inset}" width="${photo.w - 2 * inset}" height="${photo.h - 2 * inset}" preserveAspectRatio="xMidYMin slice" clip-path="url(#portrait)" xlink:href="${portrait}"/>
  `);
}

export function overview(metrics, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const cols = mobile ? 2 : 4;
  const gap = 9;
  const height = 64 + Math.ceil(metrics.length / cols) * 80;
  const title = 'GitHub at a glance';
  const cards = metrics.map(({ label, value, detail }, i) => {
    const row = Math.floor(i / cols);
    const count = Math.min(cols, metrics.length - row * cols);
    const tileWidth = (width - 36 - gap * (count - 1)) / count;
    const x = 18 + (i % cols) * (tileWidth + gap);
    const y = 50 + row * 80;
    return `${raised(x, y, tileWidth, 71, p.cards[i % p.cards.length], p)}
      ${text(x + 11, y + 20, label, 12, p.muted, 600)}
      ${text(x + 11, y + 47, value, mobile ? 23 : 25, p.ink, 700)}
      ${detail ? text(x + 12, y + 63, detail, 10, p.muted) : ''}`;
  }).join('');
  return frame(width, height, `${title}. ${metrics.map((m) => `${m.label}: ${m.value}`).join('. ')}`, p,
    `${text(18, 32, title, 23, p.ink, 800)}${cards}`);
}

export function heatmap(days, title, total, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const left = mobile ? 33 : 48;
  const firstRow = new Date(days[0].time).getUTCDay();
  const columns = Math.ceil((firstRow + days.length) / 7);
  const step = Math.min(mobile ? 13 : 27, (width - left - 18) / columns);
  const rowStep = mobile ? 10 : 13;
  const gridY = 79;
  const height = gridY + 7 * rowStep + 35;
  let lastMonthX = -100;
  const tiles = days.map(({ time, level, total: daily }) => {
    const index = firstRow + (time - days[0].time) / dayMs;
    const x = +(left + Math.floor(index / 7) * step).toFixed(2);
    const y = gridY + index % 7 * rowStep;
    const date = new Date(time);
    let label = '';
    const monthStartsHere = date.getUTCDate() === 1 || (index === firstRow && date.getUTCDate() <= 20);
    if (monthStartsHere && x - lastMonthX >= 28 && x + 25 < width) {
      label = text(x, gridY - 8, month.format(date), mobile ? 9 : 11, p.muted);
      lastMonthX = x;
    }
    const sizeX = +(step - (mobile ? 1.35 : 2.5)).toFixed(2);
    return `${label}<rect x="${x}" y="${y}" width="${sizeX}" height="${rowStep - 2}" rx="2" fill="${p.levels[level]}"><title>${date.toISOString().slice(0, 10)} · ${daily}</title></rect>`;
  }).join('');
  const weekdays = ['Mon', 'Wed', 'Fri'].map((day, i) =>
    text(left - 5, gridY + rowStep * (i * 2 + 1) + rowStep - 2, day, mobile ? 8 : 10, p.muted, 400, 'end')).join('');
  const legend = p.levels.map((color, i) => box(width - 100 + i * 12, height - 22, 10, 10, color, 'none', 2)).join('');
  return frame(width, height, `${title}: ${quantity(total, 'contribution')}`, p, `
    ${box(14, 61, width - 28, height - 89, p.panel, p.dots, 11)}
    ${text(18, 30, title, mobile ? 18 : 22, p.ink, 700)}
    ${text(18, 50, quantity(total, 'contribution'), 13, p.muted)}
    ${weekdays}${tiles}${legend}
    ${text(width - 105, height - 13, 'Less', 10, p.muted, 400, 'end')}
    ${text(width - 37, height - 13, 'More', 10, p.muted)}
  `);
}

export function trend(days, total, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const height = mobile ? 184 : 200;
  const max = Math.max(1, ...days.map((day) => day.total));
  const base = height - 39;
  const points = days.map(({ total: daily }, i) => [
    +(29 + (width - 58) * i / (days.length - 1)).toFixed(2),
    +(base - (base - 66) * daily / max).toFixed(2),
  ]);
  return frame(width, height, `Last 30 days: ${quantity(total, 'contribution')}`, p, `
    ${text(18, 29, 'Last 30 days', mobile ? 18 : 22, p.ink, 700)}
    ${text(18, 49, quantity(total, 'contribution'), 13, p.muted)}
    <path d="M29 ${base}h${width - 58}" stroke="${p.line}"/>
    <polygon points="29,${base} ${points.map((point) => point.join(',')).join(' ')} ${width - 29},${base}" fill="${p.tint}" opacity=".72"/>
    <polyline points="${points.map((point) => point.join(',')).join(' ')}" fill="none" stroke="${p.accent}" stroke-width="2.5" stroke-linejoin="round"/>
    ${text(29, height - 16, shortDate.format(days[0].time), 11, p.muted)}
    ${text(width - 29, height - 16, shortDate.format(days.at(-1).time), 11, p.muted, 400, 'end')}
  `);
}

export function bio(about, focus, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const max = mobile ? 43 : 86;
  const nowY = 69 + lines(about, max).length * 21;
  const height = nowY + 42 + lines(focus, max).length * 21;
  return frame(width, height, `About me. ${about} Now. ${focus}`, p, `
    ${box(11, 12, width - 22, nowY - 28, p.panel, p.dots, 10)}
    ${raised(11, nowY - 9, width - 25, height - nowY - 4, p.cards[4], p, 10, 2)}
    ${text(19, 32, 'About me', 21, p.ink, 700)}
    ${paragraph(19, 56, about, max, 15, p.muted)}
    ${text(19, nowY + 12, 'Now', 20, p.ink, 800)}
    ${paragraph(19, nowY + 34, focus, max, 15, p.muted)}
  `);
}

export function projectCard(project, { palette: p, mobile }) {
  const width = mobile ? 290 : 380;
  const height = mobile ? 177 : 164;
  const [fillIndex, glyph] = {
    dukanpe: [0, '<path d="M5 10h14l1 11H4zM8 10V7a4 4 0 0 1 8 0v3"/>'],
    Student_OS: [1, '<path d="m2 9 10-5 10 5-10 5zm5 3v5l5 3 5-3v-5m4-2v7"/>'],
    'muqeet-portfolio': [3, '<path d="M3 5h18v14H3zm0 4h18m-10 3-3 2 3 2m3-4 3 2-3 2"/>'],
    'hkbkce-ieeecs': [2, '<path d="m9 7-5 5 5 5m6-10 5 5-5 5m-2-13-2 16"/>'],
  }[project.repo] ?? [4, '<path d="M5 7h14v12H5zm4-3v6m6-6v6"/>'];
  const meta = [project.language, project.release, `${project.stars} ★`];
  if (project.downloads) meta.push(`${number.format(project.downloads)} downloads`);
  return frame(width, height, `${project.name}. ${project.description} ${meta.filter(Boolean).join(', ')}`, p, `
    ${raised(11, 11, width - 25, height - 25, p.cards[fillIndex], p, 13, 3)}
    ${raised(22, 22, 39, 38, p.panel, p, 8, 2)}
    <g transform="translate(29 29)" stroke="${p.ink}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">${glyph}</g>
    ${text(72, 46, project.name, mobile ? 17 : 22, p.ink, 800)}
    ${raised(width - 48, 23, 24, 24, p.accent, p, 7, 1.5)}
    <path d="M${width - 41} 40l10-10m-7 0h7v7" fill="none" stroke="${p.accentInk}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${paragraph(23, 84, project.description, mobile ? 29 : 44, 15, p.ink)}
    <path d="M23 ${height - 43}h${width - 48}" stroke="${p.ink}" opacity=".34"/>
    ${text(23, height - 25, meta.filter(Boolean).join('  ·  '), 12, p.ink, 600)}
  `);
}

export function badge(label, index, { palette: p }) {
  const width = Math.max(82, label.length * 9 + 28);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="36" role="img" aria-label="${escape(label)}">
  <title>${escape(label)}</title>
  ${raised(1, 1, width - 5, 31, p.cards[index % p.cards.length], p, 8, 2.5)}
  <g font-family="system-ui, Segoe UI, sans-serif">${text((width - 3) / 2, 22, label, 13, p.ink, 700, 'middle')}</g>
  </svg>\n`;
}
