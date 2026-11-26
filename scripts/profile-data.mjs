const api = 'https://api.github.com';
const dayMs = 86_400_000;
const dateString = (time) => new Date(time).toISOString().slice(0, 10);
const count = (value) => Number(value.replaceAll(',', ''));

async function request(url) {
  const headers = {};
  if (url.startsWith(`${api}/`)) {
    headers.Accept = 'application/vnd.github+json';
    if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
  }
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error(`${new URL(url).pathname} returned HTTP ${response.status}`);
  return response;
}

async function list(path) {
  const result = [];
  for (let page = 1; ; page++) {
    const items = await (await request(`${api}${path}?per_page=100&page=${page}`)).json();
    result.push(...items);
    if (items.length < 100) return result;
  }
}

function attr(tag, name) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];
}

async function calendar(username, dates = '') {
  const url = `https://github.com/users/${username}/contributions${dates}`;
  const html = await (await request(url)).text();
  const counts = new Map();
  for (const [, tag, text] of html.matchAll(/(<tool-tip\b[^>]*>)\s*(No|[\d,]+)\s+contributions?\b/gi)) {
    const id = attr(tag, 'for');
    if (id?.startsWith('contribution-day-component-')) {
      counts.set(id, text.toLowerCase() === 'no' ? 0 : count(text));
    }
  }
  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="\d{4}-\d{2}-\d{2}"[^>]*>/gi)) {
    const total = counts.get(attr(tag, 'id'));
    const level = Number(attr(tag, 'data-level'));
    const time = Date.parse(attr(tag, 'data-date'));
    days.push({ time, total, level });
  }
  days.sort((a, b) => a.time - b.time);
  if (!days.length || days.some(({ total, level, time }, index) =>
    !Number.isSafeInteger(total) || !Number.isInteger(level) || level < 0 || level > 4 ||
    !Number.isFinite(time) || (index > 0 && time - days[index - 1].time !== dayMs))) {
    throw new Error(`Unexpected GitHub calendar markup for ${dates || 'the rolling year'}.`);
  }
  return days;
}

function monthsBefore(time, months) {
  const date = new Date(time);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() - months;
  const max = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(date.getUTCDate(), max));
}

export const sum = (days) => days.reduce((total, day) => total + day.total, 0);

function streaks(days) {
  let longest = 0;
  let current = 0;
  for (const day of days) {
    if (day.total > 0) {
      current++;
      longest = Math.max(longest, current);
    } else if (day !== days.at(-1)) {
      current = 0;
    }
  }
  const yesterdayIsLastActive = current > 0 && days.at(-1).total === 0;
  const startAt = days.length - current - Number(yesterdayIsLastActive);
  return { longest, current, since: current ? days[startAt].time : null };
}

async function releasesFor(repos) {
  const releases = new Map();
  for (let index = 0; index < repos.length; index += 5) {
    await Promise.all(repos.slice(index, index + 5).map(async (repo) => {
      const items = (await list(`/repos/${repo.full_name}/releases`)).filter((item) => !item.draft);
      const assets = await Promise.all(items.map((item) =>
        list(`/repos/${repo.full_name}/releases/${item.id}/assets`)));
      const downloads = assets.flat().reduce((total, asset) => total + asset.download_count, 0);
      releases.set(repo.name, { downloads, tag: items.find((item) => !item.prerelease)?.tag_name });
    }));
  }
  return releases;
}

function xmlText(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (entity, key) =>
    key.startsWith('#') ? String.fromCodePoint(Number(key.replace(/^#x/i, '0x').replace(/^#/, ''))) :
      entities[key] ?? entity);
}

export function parseVideos(xml) {
  return Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g), ([, entry]) => ({
    id: entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1],
    title: xmlText(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ''),
  })).filter((video) => video.id && video.title).slice(0, 3);
}

export async function latestVideos(channel) {
  if (!channel) return [];
  let id = channel;
  if (!/^UC[\w-]{22}$/.test(id)) {
    const url = new URL(channel);
    if (url.protocol !== 'https:' || !['www.youtube.com', 'youtube.com'].includes(url.hostname)) {
      throw new Error('Set youtubeChannel to a YouTube channel URL or channel ID.');
    }
    id = url.pathname.match(/^\/channel\/(UC[\w-]{22})(?:\/|$)/)?.[1];
    if (!id) {
      const body = await (await request(url.href)).text();
      id = body.match(/<meta[^>]*itemprop="channelId"[^>]*content="(UC[\w-]{22})"/)?.[1] ??
        body.match(/"externalId":"(UC[\w-]{22})"/)?.[1];
    }
  }
  if (!id) throw new Error('Could not resolve the YouTube channel ID.');
  const feed = await (await request(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`)).text();
  if (!/<feed\b/.test(feed)) throw new Error('Unexpected YouTube feed format.');
  return parseVideos(feed);
}

export async function loadProfile(username) {
  const [account, rolling, repositories] = await Promise.all([
    request(`${api}/users/${username}`).then((response) => response.json()),
    calendar(username),
    list(`/users/${username}/repos`),
  ]);
  const last = rolling.at(-1).time;
  const currentYear = new Date(last).getUTCFullYear();
  const firstYear = new Date(account.created_at).getUTCFullYear();
  const years = Array.from({ length: currentYear - firstYear + 1 }, (_, i) => currentYear - i);
  const owned = repositories.filter((repo) => !repo.fork && !repo.private);
  const [history, releases] = await Promise.all([
    Promise.all(years.map(async (year) => {
      const start = Date.UTC(year, 0, 1);
      const end = Math.min(Date.UTC(year, 11, 31), last);
      const days = (await calendar(username, `?from=${dateString(start)}&to=${dateString(end)}`))
        .filter((day) => day.time >= start && day.time <= end);
      if (days.length !== (end - start) / dayMs + 1) throw new Error(`Incomplete ${year} history.`);
      return { year, days };
    })),
    releasesFor(owned),
  ]);
  const lifetime = history.toReversed().flatMap(({ days }) => days);
  return {
    account,
    repositories,
    releases,
    history,
    firstYear,
    sixMonths: rolling.filter((day) => day.time > monthsBefore(last, 6)),
    twelveMonths: rolling.filter((day) => day.time > monthsBefore(last, 12)),
    month: rolling.slice(-30),
    lifetime: sum(lifetime),
    ...streaks(lifetime),
    repoCount: owned.length,
    stars: owned.reduce((total, repo) => total + repo.stargazers_count, 0),
    downloads: Array.from(releases.values()).reduce((total, release) => total + release.downloads, 0),
  };
}
