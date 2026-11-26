import { mkdir, writeFile } from 'node:fs/promises';

const username = process.argv[2] ?? 'muqeet1001';
const dayMs = 86_400_000;
const out = new URL('../assets/', import.meta.url);
const format = new Intl.NumberFormat('en-US');
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const themes = {
  light: {
    bg: '#f5f3ff', surface: '#ffffff', line: '#dcd5f2', ink: '#221747',
    muted: '#5c5278', accent: '#6542ca', band: '#ebe4ff',
    levels: ['#eae6f4', '#d1c2fd', '#ad92fa', '#8255ed', '#5d32c0'],
  },
  dark: {
    bg: '#17132a', surface: '#211b36', line: '#3a2f55', ink: '#faf6ff',
    muted: '#c2b6d8', accent: '#c4a8ff', band: '#342550',
    levels: ['#332a49', '#513774', '#7953ae', '#a779ed', '#d0b1ff'],
  },
};

if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(username)) {
  throw new Error('Provide a valid GitHub username.');
}

// Use the same anonymous contribution calendar visitors can see on the profile.
const response = await fetch(`https://github.com/users/${username}/contributions`, {
  signal: AbortSignal.timeout(20_000),
});
if (!response.ok) throw new Error(`GitHub calendar returned HTTP ${response.status}.`);
const page = await response.text();
const counts = new Map(
  Array.from(page.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-component-[^"]+)"[^>]*>\s*(No|[\d,]+)\s+contributions?\b/gi),
    ([, id, count]) => [id, count.toLowerCase() === 'no' ? 0 : Number(count.replaceAll(',', ''))]),
);
const calendar = Array.from(page.matchAll(/<td\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*\bid="(contribution-day-component-[^"]+)"[^>]*\bdata-level="([0-4])"[^>]*>/gi),
  ([, date, id, level]) => ({ time: Date.parse(date), level: Number(level), count: counts.get(id) }),
).sort((a, b) => a.time - b.time);

if (calendar.length < 365 || calendar.length > 375 ||
    calendar.some((day, index) => day.count === undefined || (index && day.time - calendar[index - 1].time !== dayMs))) {
  throw new Error('GitHub returned an incomplete or unfamiliar contribution calendar.');
}

const days = calendar.slice(-365);
const total = days.reduce((sum, day) => sum + day.count, 0);
const activeDays = days.filter(day => day.count > 0).length;
let streak = 0;
let longest = 0;
for (const day of days) {
  streak = day.count > 0 ? streak + 1 : 0;
  longest = Math.max(longest, streak);
}

function render(theme) {
  const firstWeekday = new Date(days[0].time).getUTCDay();
  const weekCount = Math.ceil((firstWeekday + days.length) / 7);
  const step = 13;
  const gridX = 57;
  const gridY = 239;
  const months = new Map();
  const cells = days.map(({ time, count, level }, index) => {
    const cell = index + firstWeekday;
    const week = Math.floor(cell / 7);
    const date = new Date(time);
    if (date.getUTCDate() === 1 && week > 0 && week < weekCount - 2) {
      months.set(week, monthFormat.format(date));
    }
    return `<rect x="${gridX + week * step}" y="${gridY + cell % 7 * step}" width="10" height="10" rx="2.2" fill="${theme.levels[level]}"><title>${date.toISOString().slice(0, 10)}: ${count} contributions</title></rect>`;
  }).join('\n');
  const monthLabels = Array.from(months, ([week, month]) =>
    `<text x="${gridX + week * step}" y="228">${month}</text>`,
  ).join('\n');
  const weekdays = ['Mon', 'Wed', 'Fri'].map((day, index) =>
    `<text x="56" y="${260 + index * 26}" text-anchor="end">${day}</text>`,
  ).join('\n');
  const metrics = [
    [25, total, 'Contributions'],
    [276, activeDays, 'Active days'],
    [527, longest, 'Longest streak (days)'],
  ].map(([x, value, label]) => `
    <rect x="${x}" y="107" width="228" height="78" rx="12" fill="${theme.surface}" stroke="${theme.line}"/>
    <text x="${x + 15}" y="146" fill="${theme.ink}" font-size="31" font-weight="700">${format.format(value)}</text>
    <text x="${x + 16}" y="168" fill="${theme.muted}" font-size="14">${label}</text>`).join('');
  const legend = theme.levels.map((level, index) =>
    `<rect x="${662 + index * step}" y="342" width="10" height="10" rx="2.2" fill="${level}"/>`,
  ).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="369" viewBox="0 0 780 369" role="img" aria-labelledby="title desc">
  <title id="title">Muqeet's GitHub activity</title>
  <desc id="desc">${format.format(total)} contributions across ${activeDays} active days, with a longest streak of ${longest} days in the past year. A calendar heatmap shows daily activity.</desc>
  <rect x=".5" y=".5" width="779" height="368" rx="18" fill="${theme.bg}" stroke="${theme.line}"/>
  <g font-family="system-ui, Segoe UI, sans-serif">
    <rect x="25" y="20" width="53" height="63" rx="12" fill="${theme.band}"/>
    <path d="M43 44l-6 7 6 7m17-14 6 7-6 7m-6-17-5 20" fill="none" stroke="${theme.accent}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="92" y="54" fill="${theme.ink}" font-size="35" font-weight="750">Muqeet</text>
    <text x="94" y="76" fill="${theme.muted}" font-size="15">Full-stack developer</text>
    <text x="754" y="46" text-anchor="end" fill="${theme.accent}" font-size="14" font-weight="700">@${username}</text>
    <text x="754" y="69" text-anchor="end" fill="${theme.muted}" font-size="13">GitHub activity · past year</text>
    <path d="M25 94h730" stroke="${theme.line}"/>
    ${metrics}
    <rect x="25" y="201" width="730" height="128" rx="12" fill="${theme.surface}" stroke="${theme.line}"/>
    <g fill="${theme.muted}" font-size="11">${monthLabels}${weekdays}</g>
    ${cells}
    <text x="655" y="351" text-anchor="end" fill="${theme.muted}" font-size="11">Less</text>
    ${legend}
    <text x="731" y="351" fill="${theme.muted}" font-size="11">More</text>
  </g>
</svg>
`;
}

await mkdir(out, { recursive: true });
await Promise.all(Object.entries(themes).map(([name, theme]) =>
  writeFile(new URL(`activity-${name}.svg`, out), render(theme)),
));
console.log(`Rendered ${days.length} days and ${total} contributions for @${username}.`);
