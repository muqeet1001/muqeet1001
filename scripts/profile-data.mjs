const api = 'https://api.github.com/graphql';
const dayMs = 86_400_000;
const count = (value) => Number(value.replaceAll(',', ''));

async function fetchChecked(url, options = {}) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(45_000) });
    if (response.ok) return response;
    if (attempt === 3 || ![429, 500, 502, 503, 504].includes(response.status)) {
      throw new Error(`${new URL(url).pathname} returned HTTP ${response.status}`);
    }
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
  }
}

async function graphql(query, variables) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Set GH_TOKEN to read public GitHub commit statistics.');
  const response = await fetchChecked(api, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors.map(({ message }) => message).join(', '));
  return data;
}

function attr(tag, name) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];
}

async function calendar(username) {
  const url = `https://github.com/users/${username}/contributions`;
  const html = await (await fetchChecked(url)).text();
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
    throw new Error('Unexpected GitHub contribution calendar markup.');
  }
  return days;
}

// Keep the branch tip fixed while paging through its authored commits.
const authoredHistory = `fragment AuthoredHistory on Commit {
  id
  history(first: 40, after: $commitsAfter, author: {id: $author}) {
    pageInfo { hasNextPage endCursor }
    nodes { additions deletions }
  }
}`;

const repositoriesQuery = `query($login: String!, $after: String, $author: ID!, $commitsAfter: String) {
  user(login: $login) {
    repositories(first: 10, after: $after, ownerAffiliations: [OWNER], privacy: PUBLIC, isFork: false,
                 orderBy: {field: NAME, direction: ASC}) {
      pageInfo { hasNextPage endCursor }
      nodes { stargazerCount defaultBranchRef { target { ...AuthoredHistory } } }
    }
  }
}
${authoredHistory}`;

const historyQuery = `query($tip: ID!, $author: ID!, $commitsAfter: String) {
  node(id: $tip) { ...AuthoredHistory }
}
${authoredHistory}`;

export async function loadProfile(login) {
  const [{ user }, days] = await Promise.all([
    graphql(`query($login: String!) {
      user(login: $login) { id createdAt followers { totalCount } }
    }`, { login }),
    calendar(login),
  ]);
  if (!user) throw new Error(`GitHub user ${login} was not found.`);
  const stats = {
    joined: user.createdAt,
    followers: user.followers.totalCount,
    contributions: days.slice(-365).reduce((sum, day) => sum + day.total, 0),
    repos: 0, stars: 0, commits: 0, additions: 0, deletions: 0,
  };
  let after = null;
  do {
    const { user: owner } = await graphql(repositoriesQuery, { login, author: user.id, after });
    const repos = owner.repositories;
    for (const repo of repos.nodes) {
      stats.repos++;
      stats.stars += repo.stargazerCount;
      const tip = repo.defaultBranchRef?.target;
      if (!tip) continue;
      let history = tip.history;
      for (;;) {
        for (const commit of history.nodes) {
          stats.commits++;
          stats.additions += commit.additions;
          stats.deletions += commit.deletions;
        }
        if (!history.pageInfo.hasNextPage) break;
        const next = await graphql(historyQuery, {
          tip: tip.id, author: user.id, commitsAfter: history.pageInfo.endCursor,
        });
        history = next.node.history;
      }
    }
    after = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
  } while (after);
  return stats;
}
