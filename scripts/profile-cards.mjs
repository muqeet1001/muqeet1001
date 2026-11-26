const themes = {
  light: {
    bg: '#f5f3ff', panel: '#fff', line: '#dcd5f2', ink: '#221747', muted: '#5c5278',
    accent: '#6542ca', tint: '#ebe4ff', levels: ['#eae6f4', '#d1c2fd', '#ad92fa', '#8255ed', '#5d32c0'],
  },
  dark: {
    bg: '#17132a', panel: '#211b36', line: '#3a2f55', ink: '#faf6ff', muted: '#c2b6d8',
    accent: '#c4a8ff', tint: '#342550', levels: ['#332a49', '#513774', '#7953ae', '#a779ed', '#d0b1ff'],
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

function box(x, y, width, height, fill, border = 'none', radius = 12) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" stroke="${border}"/>`;
}

function frame(width, height, title, palette, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
${box(.5, .5, width - 1, height - 1, palette.bg, palette.line, 17)}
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

export function hero(config, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const height = mobile ? 173 : 191;
  const accentX = width - (mobile ? 48 : 102);
  const caption = `Hi, I’m ${config.name}. ${config.headline}`;
  return frame(width, height, caption, p, `
    <circle cx="${accentX}" cy="74" r="${mobile ? 24 : 72}" fill="${p.tint}"/>
    <path d="M${accentX - 12} 66l-8 8 8 8m24-16 8 8-8 8m-8-21-7 26" fill="none" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    ${text(24, 32, `@${config.username}`, 13, p.accent, 700)}
    ${text(24, mobile ? 85 : 94, `Hi, I’m ${config.name}`, mobile ? 35 : 50, p.ink, 700)}
    ${text(25, mobile ? 114 : 126, config.role, 17, p.muted, 600)}
    <path d="M24 ${height - 44}h${width - 48}" stroke="${p.line}"/>
    ${text(24, height - 18, config.headline, mobile ? 13 : 15, p.muted)}
  `);
}

export function overview(metrics, { palette: p, mobile }) {
  const width = mobile ? 390 : 780;
  const cols = mobile ? 2 : 4;
  const gap = 9;
  const tileWidth = (width - 36 - gap * (cols - 1)) / cols;
  const height = 64 + Math.ceil(metrics.length / cols) * 80;
  const title = 'GitHub at a glance';
  const cards = metrics.map(({ label, value, detail }, i) => {
    const x = 18 + (i % cols) * (tileWidth + gap);
    const y = 50 + Math.floor(i / cols) * 80;
    return `${box(x, y, tileWidth, 71, p.panel, p.line)}
      ${text(x + 11, y + 20, label, 12, p.muted, 600)}
      ${text(x + 11, y + 47, value, mobile ? 23 : 25, p.ink, 700)}
      ${detail ? text(x + 12, y + 63, detail, 10, p.muted) : ''}`;
  }).join('');
  return frame(width, height, `${title}. ${metrics.map((m) => `${m.label}: ${m.value}`).join('. ')}`, p,
    `${text(18, 32, title, 21, p.ink, 700)}${cards}`);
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
    <polygon points="29,${base} ${points.map((point) => point.join(',')).join(' ')} ${width - 29},${base}" fill="${p.tint}"/>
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
    ${text(19, 32, 'About me', 21, p.ink, 700)}
    ${paragraph(19, 56, about, max, 15, p.muted)}
    <path d="M19 ${nowY - 16}h${width - 38}" stroke="${p.line}"/>
    ${text(19, nowY + 9, 'Now', 20, p.accent, 700)}
    ${paragraph(19, nowY + 34, focus, max, 15, p.muted)}
  `);
}

export function projectCard(project, { palette: p, mobile }) {
  const width = mobile ? 290 : 380;
  const height = mobile ? 142 : 132;
  const meta = [project.language, project.release, `${project.stars} ★`];
  if (project.downloads) meta.push(`${number.format(project.downloads)} downloads`);
  return frame(width, height, `${project.name}. ${project.description} ${meta.filter(Boolean).join(', ')}`, p, `
    ${box(15, 15, 5, 25, p.accent, 'none', 2)}
    ${text(29, 33, project.name, mobile ? 21 : 23, p.ink, 700)}
    ${text(width - 16, 32, '↗', 19, p.accent, 700, 'end')}
    ${paragraph(16, 59, project.description, mobile ? 29 : 46, mobile ? 16 : 14, p.muted)}
    <path d="M16 ${height - 34}h${width - 32}" stroke="${p.line}"/>
    ${text(16, height - 13, meta.filter(Boolean).join('  ·  '), 13, p.accent, 600)}
  `);
}

export function badge(label, { palette: p }) {
  const width = Math.max(82, label.length * 9 + 28);
  return frame(width, 36, label, p, text(width / 2, 23, label, 14, p.accent, 700, 'middle'));
}
