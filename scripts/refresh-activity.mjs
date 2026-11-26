import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { latestVideos, loadProfile, sum } from './profile-data.mjs';
import { badge, bio, escape, heatmap, hero, number, overview, projectCard, quantity, shortDate, trend, variants } from './profile-cards.mjs';

const file = new URL('../profile.json', import.meta.url);
const output = new URL('../assets/profile/', import.meta.url);
const config = JSON.parse(await readFile(file, 'utf8'));
const portrait = 'data:image/jpeg;base64,' + await readFile(new URL('../assets/profile-portrait.jpg', import.meta.url), 'base64');
if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(config.username)) {
  throw new Error('Set a valid GitHub username in profile.json.');
}
const profileUrl = `https://github.com/${config.username}`;
const data = await loadProfile(config.username);
const files = new Map();

function publicUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Profile links must use HTTPS.');
  return escape(url.href);
}

function linked(url, label) {
  return `<a href="${publicUrl(url)}">${label}</a>`;
}

function picture(name, alt, render, width = '100%') {
  for (const variant of variants) files.set(`${name}-${variant.suffix}.svg`, render(variant));
  const path = (suffix) => `assets/profile/${name}-${suffix}.svg`;
  return `<picture>
  <source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="${path('phone-dark')}">
  <source media="(max-width: 600px)" srcset="${path('phone-light')}">
  <source media="(prefers-color-scheme: dark)" srcset="${path('dark')}">
  <img width="${width}" src="${path('light')}" alt="${escape(alt)}">
</picture>`;
}

function badges(links) {
  return links.map(({ label, url }, index) => {
    const name = `link-${index + 1}`;
    for (const variant of variants.filter(({ mobile }) => !mobile)) {
      files.set(`${name}-${variant.theme}.svg`, badge(label, index, variant));
    }
    return linked(url, `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/profile/${name}-dark.svg"><img height="36" src="assets/profile/${name}-light.svg" alt="${escape(label)}"></picture>`);
  }).join('\n');
}

function graph(name, days, title, collapsed = false) {
  const total = sum(days);
  const alt = `${title} · ${quantity(total, 'contribution')}`;
  const image = picture(name, alt, (variant) => heatmap(days, title, total, variant));
  return collapsed ? `<details>
  <summary>${escape(alt)}</summary>

${image}

</details>` : image;
}

function projectMarkup(project) {
  const repo = data.repositories.find((item) => !item.private && item.name === project.repo);
  if (!repo) throw new Error(`Missing public project repository: ${project.repo}`);
  const release = data.releases.get(repo.name);
  const details = {
    ...project,
    language: repo.language,
    stars: repo.stargazers_count,
    release: release?.tag,
    downloads: release?.downloads,
  };
  return linked(project.url || repo.html_url, picture(`project-${repo.name.toLowerCase()}`,
    `${project.name}. ${project.description}`, (variant) => projectCard(details, variant), '49%'));
}

async function videosBlock() {
  if (!config.youtubeChannel) return '';
  let videos;
  try {
    videos = await latestVideos(config.youtubeChannel);
  } catch (error) {
    console.warn(`YouTube refresh failed: ${error.message}`);
    const cache = await readFile(new URL('videos.json', output), 'utf8').then(JSON.parse).catch((cacheError) => {
      if (cacheError.code === 'ENOENT') return {};
      throw cacheError;
    });
    videos = cache.channel === config.youtubeChannel ? cache.videos : [];
  }
  files.set('videos.json', JSON.stringify({ channel: config.youtubeChannel, videos }, null, 2) + '\n');
  if (!videos.length) return '';
  return `## Latest videos

<p align="center">
${videos.map(({ id, title }) => linked(`https://www.youtube.com/watch?v=${id}`,
    `<img width="32%" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="${escape(title)}">`)).join('\n')}
</p>`;
}

const primaryUrl = config.links[0]?.url || profileUrl;
const monthTotal = sum(data.month);
const metrics = [
  { label: 'Past-year contributions', value: number.format(sum(data.twelveMonths)) },
  { label: 'Current streak', value: quantity(data.current, 'day'), detail: data.since ? `Since ${shortDate.format(data.since)}` : '' },
  { label: 'Longest streak', value: quantity(data.longest, 'day') },
  { label: `Contributions since ${data.firstYear}`, value: number.format(data.lifetime) },
  { label: 'Public original repos', value: number.format(data.repoCount) },
  { label: 'Stars earned', value: number.format(data.stars) },
  { label: 'Release downloads', value: number.format(data.downloads) },
];
const recent = data.repositories.filter((repo) => !repo.private && !repo.archived && !repo.fork && repo.name !== config.username)
  .sort((a, b) => b.pushed_at.localeCompare(a.pushed_at))[0];
const now = config.currentFocus || (recent ? `Recently updated on GitHub: ${recent.name}.` : 'Explore my public projects below.');
const videos = await videosBlock();
const sections = [
  '<!-- Generated nightly. Edit profile.json to change your bio, links, projects or YouTube channel. -->',
  linked(primaryUrl, picture('hero', `Portrait of ${config.name}. ${config.headline}`, (variant) => hero(config, portrait, variant))),
  config.links.length ? `<p align="center">\n${badges(config.links)}\n</p>` : '',
  picture('github', metrics.map(({ label, value, detail }) => `${label}: ${value}${detail ? ` (${detail})` : ''}`).join('. '),
    (variant) => overview(metrics, variant)),
  graph('graph-6m', data.sixMonths, 'Last 6 months'),
  graph('graph-12m', data.twelveMonths, 'Last 12 months', true),
  ...data.history.map(({ year, days }) => graph(`graph-${year}`, days, String(year), true)),
  picture('line-30d', `Last 30 days · ${quantity(monthTotal, 'contribution')}`, (variant) => trend(data.month, monthTotal, variant)),
  picture('about', `About me. ${config.about} Now. ${now}`, (variant) => bio(config.about, now, variant)),
  '## What I ship',
  `<p align="center">\n${config.projects.map(projectMarkup).join('\n')}\n</p>`,
  `<p align="center"><sub>${config.moreProjects.map(({ label, url }) => linked(url, escape(label))).join(' · ')}</sub></p>`,
  videos,
  `<p align="center"><sub>Activity refreshed nightly by GitHub Actions · ${linked(primaryUrl, escape(config.links[0]?.label || config.username))}</sub></p>`,
];

await mkdir(output, { recursive: true });
await Promise.all(Array.from(files, ([name, content]) => writeFile(new URL(name, output), content)));
await writeFile(new URL('../README.md', import.meta.url), sections.filter(Boolean).join('\n\n') + '\n');
await Promise.all((await readdir(output)).filter((name) => !files.has(name) && /\.(svg|json)$/.test(name))
  .map((name) => unlink(new URL(name, output))));
console.log(`Updated @${config.username}: ${number.format(data.lifetime)} contributions across ${data.history.length} calendar years, ${data.repoCount} original public repositories.`);
