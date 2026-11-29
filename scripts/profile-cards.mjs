const themes = {
  light: {
    bg: '#f6f8fa', ink: '#24292f', key: '#953800', value: '#0a3069',
    dots: '#a5b2c0', rule: '#657383', added: '#1a7f37', removed: '#b4232f',
  },
  dark: {
    bg: '#161b22', ink: '#c9d1d9', key: '#ffa657', value: '#a5d6ff',
    dots: '#677687', rule: '#8994a1', added: '#56d364', removed: '#ff7b72',
  },
};

export const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const number = new Intl.NumberFormat('en-US');
const month = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' });

export function contactLinks(links) {
  return links.map(({ label, url }) => {
    const address = new URL(url);
    if (!['https:', 'mailto:'].includes(address.protocol)) throw new Error(`Invalid contact URL for ${label}.`);
    const path = address.pathname.replace(/\/$/, '');
    let display = address.hostname + path;
    if (address.protocol === 'mailto:') display = address.pathname;
    if (address.hostname === 'www.linkedin.com') display = path.split('/').at(-1);
    if (address.hostname === 'github.com') display = '@' + path.slice(1);
    return { label, url: address.href, display };
  });
}

export function description(config, stats) {
  return `ASCII portrait of ${config.name}, a ${config.role.toLowerCase()} in ${config.terminal.location}. ` +
    `Works with ${config.terminal.languages}, ${config.terminal.web}, ${config.terminal.mobile}. ` +
    `Building ${config.terminal.building} and learning about ${config.terminal.learning}. ` +
    `Projects include ${config.projects.slice(0, 2).map(({ name }) => name).join(' and ')}. ` +
    `${number.format(stats.repos)} public non-fork repositories, ` +
    `${number.format(stats.stars)} stars and ${number.format(stats.followers)} followers. ` +
    `On the default branches of those repositories, GitHub attributes ${number.format(stats.commits)} commits, ` +
    `${number.format(stats.additions)} line additions and ${number.format(stats.deletions)} deletions to ${config.username}. ` +
    `The public contribution calendar records ${number.format(stats.contributions)} contributions in the last 365 days.`;
}

// Sparse glyphs carry shadows in the dark portrait and highlights in the light one.
const portraitInks = new Map([
  [" '-._`", 'faint'], ['"*,:;<=>^r~', 'soft'],
  ['!()+/357?FJLTY[\\]cfijlnstuvxz{|}', 'mid'], ['$%&0MNQW@', 'dense'],
].flatMap(([glyphs, ink]) => Array.from(glyphs, (glyph) => [glyph, ink])));

function shadedLine(line) {
  const runs = [];
  for (const glyph of line) {
    const ink = portraitInks.get(glyph) || '';
    const last = runs.at(-1);
    if (last && last.ink === ink) last.text += glyph;
    else runs.push({ ink, text: glyph });
  }
  return runs.map(({ ink, text }) => ink
    ? `<tspan class="${ink}">${escape(text)}</tspan>` : escape(text)).join('');
}

function portraitGroup(portrait, x, top, scale) {
  // Fixed advances keep the 72-column portrait aligned across monospace fonts.
  const rows = portrait.replaceAll('\r', '').trimEnd().split('\n');
  const lines = rows.flatMap((line, row) => line ? [
    `<text x="0" y="${(6.9 + row * 8.60).toFixed(2)}" textLength="${(line.length * 348 / 72).toFixed(2)}" lengthAdjust="spacingAndGlyphs">${shadedLine(line)}</text>`,
  ] : []);
  return `<g aria-hidden="true" transform="translate(${x} ${top}) scale(${scale})" font-size="8.9" xml:space="preserve">
${lines.join('\n')}
</g>`;
}

export function renderCard(config, stats, contacts, portrait, theme, mobile) {
  const palette = themes[theme];
  const width = mobile ? 390 : 985;
  const x = mobile ? 16 : 390;
  const right = width - (mobile ? 16 : 20);
  const columns = mobile ? 49 : 60;
  const cell = (right - x) / columns;
  const step = mobile ? 19 : 21;
  let y = mobile ? 26 : 34;
  const body = [];

  function textAt(parts, start = x) {
    const length = parts.reduce((sum, [value]) => sum + value.length, 0);
    const markup = parts.map(([value, style]) => style
      ? `<tspan class="${style}">${escape(value)}</tspan>` : escape(value)).join('');
    body.push(`<text x="${start.toFixed(2)}" y="${y}" textLength="${(length * cell).toFixed(2)}" lengthAdjust="spacingAndGlyphs">${markup}</text>`);
  }

  function heading(title) {
    textAt([[title]]);
    const start = x + (title.length + 1) * cell;
    body.push(`<path d="M${start.toFixed(2)} ${y - 5}H${right}" stroke="${palette.rule}" stroke-width="1"/>`);
    y += step;
  }

  function field(label, parts, space = columns, withBullet = true) {
    const prefix = withBullet ? '. ' : '';
    const valueLength = parts.reduce((sum, [value]) => sum + value.length, 0);
    const dots = Math.max(1, space - prefix.length - label.length - valueLength - 3);
    return [[prefix, 'dots'], [label, 'key'], [':'], [' ' + '.'.repeat(dots) + ' ', 'dots'], ...parts];
  }

  function row(label, value) {
    const parts = Array.isArray(value) ? value : [[String(value), 'value']];
    const length = parts.reduce((total, [part]) => total + part.length, 0);
    if (label.length + length + 6 <= columns) {
      textAt(field(label, parts));
      y += step;
      return;
    }
    textAt([['. ', 'dots'], [label, 'key'], [':']]);
    y += step;
    // A long contact address can wrap underneath its label on narrow screens.
    for (const [part, style] of parts) {
      for (let i = 0; i < part.length; i += columns - 2) {
        textAt([[part.slice(i, i + columns - 2), style]], x + 2 * cell);
        y += step;
      }
    }
  }

  function pair(leftLabel, leftValue, rightLabel, rightValue) {
    const left = number.format(leftValue), rightValueText = number.format(rightValue);
    const leftWidth = Math.floor((columns - 3) / 2);
    const rightWidth = columns - 3 - leftWidth;
    if (leftLabel.length + left.length + 6 > leftWidth || rightLabel.length + rightValueText.length + 4 > rightWidth) {
      row(leftLabel, left);
      row(rightLabel, rightValueText);
      return;
    }
    textAt([...field(leftLabel, [[left, 'value']], leftWidth), [' | ', 'dots'],
      ...field(rightLabel, [[rightValueText, 'value']], rightWidth, false)]);
    y += step;
  }

  heading(`${config.username}@github`);
  if (mobile) {
    body.push(portraitGroup(portrait, (width - 348 * 0.54) / 2, y - 8, 0.54));
    y += 252;
  }
  row('Name', config.name);
  row('Role', config.role);
  row('Location', config.terminal.location);
  row('GitHub since', month.format(new Date(stats.joined)));
  y += 11;
  row('Languages', config.terminal.languages);
  row('Web', config.terminal.web);
  row('Mobile', config.terminal.mobile);
  y += 11;
  row('Building', config.terminal.building);
  row('Learning', config.terminal.learning);
  row('Projects', config.projects.slice(0, 2).map((project) => project.name).join(', '));
  y += 17;
  heading('- Contact');
  for (const { label, display } of contacts) row(label, display);
  y += 17;
  heading('- GitHub Stats');
  pair('Original repos', stats.repos, 'Stars', stats.stars);
  pair('Commits', stats.commits, 'Followers', stats.followers);
  row('Contributions (365d)', number.format(stats.contributions));
  row('Lines changed', [['+' + number.format(stats.additions), 'added'], [' / ', 'dots'],
    ['−' + number.format(stats.deletions), 'removed']]);

  const height = Math.max(mobile ? 0 : 530, y - step + 20);
  if (!mobile) body.unshift(portraitGroup(portrait, 22, (height - 54 * 8.60) / 2, 1));
  const css = Object.entries(palette).filter(([name]) => !['bg', 'ink', 'rule'].includes(name))
    .map(([name, color]) => `.${name}{fill:${color}}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
<title id="title">${escape(config.name)} | GitHub profile</title>
<desc id="desc">${escape(description(config, stats))}</desc>
<style>text{white-space:pre}.faint{fill-opacity:.30}.soft{fill-opacity:.52}.mid{fill-opacity:.76}.dense{font-weight:bold}${css}</style>
<rect width="${width}" height="${height}" rx="15" fill="${palette.bg}"/>
<g fill="${palette.ink}" font-family="Consolas, 'Liberation Mono', Menlo, monospace" font-size="${mobile ? 13.5 : 16}" xml:space="preserve">
${body.join('\n')}
</g>
</svg>\n`;
}
