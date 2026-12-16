import { readFile, rename, writeFile } from 'node:fs/promises';

const owner = 'Voccccc';
const output = new URL('../catalogue/projects.json', import.meta.url);
const overrides = JSON.parse(await readFile(new URL('../catalogue/overrides.json', import.meta.url)));
const topicCategories = new Map([
  ['syndicate-chess', 'chess'],
  ['syndicate-ps2', 'ps2'],
  ['syndicate-misc', 'misc']
]);
const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function github(path, accept = headers.Accept, allowMissing = false) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: { ...headers, Accept: accept }, signal: AbortSignal.timeout(20_000)
  });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub ${response.status} for ${path}`);
  return response.headers.get('content-type')?.includes('application/json') && !accept.includes('.raw+')
    ? response.json() : response.text();
}

async function list(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await github(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

function classify(repo, readme, files) {
  const summary = [repo.name, repo.description, ...(repo.topics ?? []), readme].join(' ');
  if (/\b(?:uci|xboard|winboard)\b/i.test(summary) && /\bchess\b/i.test(summary)) return 'chess';
  if (/\b(?:ps2|playstation\s*2|pcsx2|ps2sdk)\b/i.test(summary) &&
      /\b(?:utility|tool|editor|converter|patcher|loader|manager|extractor)\b/i.test(summary)) return 'ps2';
  const hasSource = files.some(file => /^(src|source|lib|app|packages)$/i.test(file.name) ||
    /\.(?:c|cpp|h|rs|go|java|py|js|ts|cs|lua|asm|sh|rb|swift|zig|kt|ipynb)$/i.test(file.name));
  return repo.description && readme && hasSource ? 'misc' : null;
}

const repositories = await list(`/users/${owner}/repos?type=owner`);
const projects = [];
for (const repo of repositories) {
  const override = Object.hasOwn(overrides, repo.name) ? overrides[repo.name] : {};
  if (repo.private || repo.visibility !== 'public' || repo.fork || override.exclude ||
      repo.owner.login.toLowerCase() !== owner.toLowerCase() ||
      [owner.toLowerCase(), `${owner.toLowerCase()}.github.io`, '.github', 'syndicate-systems'].includes(repo.name.toLowerCase())) continue;
  const path = `/repos/${owner}/${encodeURIComponent(repo.name)}`;
  const topicMatches = (repo.topics ?? []).filter(topic => topicCategories.has(topic));
  // GitHub can report zero size for a populated new repository.
  if (repo.size === 0 && (!topicMatches.length || !(await github(`${path}/contents`, headers.Accept, true))?.length)) continue;
  let category = override.category;
  if (!category && topicMatches.length === 1) category = topicCategories.get(topicMatches[0]);
  if (!category && topicMatches.length > 1) {
    console.warn(`${repo.name} has multiple Syndicate category topics. Using repository contents to classify it.`);
  }
  if (!category) {
    const [readme, files] = await Promise.all([
      github(`${path}/readme`, 'application/vnd.github.raw+json', true),
      github(`${path}/contents`)
    ]);
    category = classify(repo, readme, files);
  }
  const description = override.description ?? repo.description;
  if (!category || !description) {
    console.log(`Skipped ${repo.name}: add a category and description override to include it.`);
    continue;
  }
  if (!['chess', 'ps2', 'misc'].includes(category)) throw new Error(`Unknown category for ${repo.name}`);
  const stable = await github(`${path}/releases/latest`, headers.Accept, true);
  // Preview releases are shown only when the project has never published a stable release.
  const release = stable ?? (await list(`${path}/releases`)).find(item => !item.draft);
  const asset = release?.assets.find(item =>
    !/sha\d*|checksum|source|\.sig$|\.asc$/i.test(item.name) && /\.(zip|7z|exe|tar\.gz|dmg|AppImage)$/i.test(item.name));
  projects.push({
    name: repo.name, category, description,
    release: release ? { tag: release.tag_name, ...(release.prerelease ? { preview: true } : {}),
      ...(asset ? { asset: asset.name } : {}) } : null
  });
}
projects.sort((a, b) => a.name.localeCompare(b.name, 'en'));
const temporary = new URL(`${output.href}.tmp`);
await writeFile(temporary, JSON.stringify({ owner, projects }, null, 2) + '\n');
await rename(temporary, output);
console.log(`Saved ${projects.length} public projects. Run npm run build to compile the snapshot.`);
