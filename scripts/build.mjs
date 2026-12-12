import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { owner, projects } = JSON.parse(await readFile('catalogue/projects.json', 'utf8'));
const categories = [
  ['chess', 'Chess Engines'], ['ps2', 'PS2 Utilities'], ['misc', 'Miscellaneous Projects']
];
if (owner !== 'Voccccc') throw new Error('The product archives belong to Voccccc');
const profile = `https://github.com/${owner}`;
const corporateCopy = 'Not a real corporation. My personal portfolio website. Yes, this is a real Commodore PET program running on a local emulator.';
const links = [null, profile];
const products = projects.map(project => {
  const { name, category, description, release } = project;
  if (!/^[\w.-]{1,100}$/.test(name) || name === '.' || name === '..' ||
      !categories.some(([id]) => id === category) || !description?.trim()) {
    throw new Error(`Invalid project record: ${JSON.stringify(project)}`);
  }
  const url = `${profile}/${name}`;
  const sourceId = addLink(url);
  const releaseURL = release && `${url}/releases/tag/${encodeURIComponent(release.tag)}`;
  const download = release?.asset && `${url}/releases/download/${encodeURIComponent(release.tag)}/${encodeURIComponent(release.asset)}`;
  const releaseId = release && addLink(download || releaseURL);
  return { ...project, url, sourceId, releaseURL, download, releaseId, screen: `product_${sourceId}` };
});
if (new Set(products.map(p => p.name.toLowerCase())).size !== products.length) throw new Error('Duplicate project names');

function addLink(url) {
  if (links.length >= 256) throw new Error('PET bridge link table is full');
  return links.push(url) - 1;
}

function screenCode(char) {
  const code = char.toUpperCase().charCodeAt(0);
  if (code >= 65 && code <= 90) return code - 64;
  if (char === '@') return 0;
  if (char === '─') return 64;
  if (char === '■') return 160;
  if (code >= 32 && code <= 63) return code;
  throw new Error(`Unsupported PET display character: ${char}`);
}

function display(text) {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .replace(/[^ -?@A-Za-z─■]/g, '?');
}

function wrap(text, width = 36) {
  const words = display(text).split(/\s+/).flatMap(word => word.match(new RegExp(`.{1,${width}}`, 'g')) ?? []);
  const lines = [];
  for (const word of words) {
    if (lines.at(-1)?.length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

function clip(text, width) {
  return text.length > width ? text.slice(0, width - 3).trimEnd() + '...' : text;
}

const pages = [];
function page(id, title, footer = 'B BACK   H INDEX   RETURN SELECT') {
  const rows = [];
  const actions = [];
  const put = (y, line, x = 2) => {
    if (x + line.length > 40 || y > 24) throw new Error(`Screen overflow: ${id}, row ${y}, ${line}`);
    rows.push([y * 40 + x, [...line].map(screenCode)]);
  };
  const rule = row => put(row, '─'.repeat(36));
  const option = (row, key, label, target, link = false) => {
    put(row, `${key}  ${label}`);
    actions.push({ row, key: key.charCodeAt(0), target, kind: Number(link) });
  };
  const back = target => {
    actions.push({ row: 255, key: 66, target, kind: 0 });
  };
  put(1, 'S32 GE                  SYSTEM READY');
  rule(2);
  if (title) put(4, title);
  rule(22);
  if (footer) put(23, footer);
  pages.push({ id, rows, actions });
  return { put, rule, option, back, actions };
}

const home = page('home', '', '1-5 SELECT            RETURN TO OPEN');
[
  '  ■■■■■■■',
  ' ■■',
  '  ■■■■■',
  '      ■■',
  '■■■■■■■'
].forEach((line, index) => home.put(4 + index, line));
home.put(4, 'SYNDICATE SYSTEMS', 12);
home.put(6, 'ENGINEERING ASYMMETRY', 12);
home.put(8, 'SOFTWARE CATALOGUE', 12);
home.rule(9);
home.put(10, 'MAIN MENU');
categories.forEach(([id, label], index) => home.option(12 + index * 2, String(index + 1), label, `${id}_0`));
home.option(18, '4', 'GitHub Source Archives', 'archives');
home.option(20, '5', 'Corporate Information', 'corporate');
for (const action of home.actions) home.put(action.row, '>', 37);

const perPage = 5;
const productBack = new Map();
for (const [category, label] of categories) {
  const entries = products.filter(project => project.category === category);
  const count = Math.max(1, Math.ceil(entries.length / perPage));
  for (let index = 0; index < count; index++) {
    const id = `${category}_${index}`;
    const catalogue = page(id, label);
    catalogue.put(6, `PRODUCT REGISTER           ${index + 1}/${count}`);
    catalogue.rule(7);
    entries.slice(index * perPage, (index + 1) * perPage).forEach((project, slot) => {
      catalogue.option(9 + 2 * slot, String(slot + 1), clip(display(project.name), 33), project.screen);
      productBack.set(project.screen, id);
    });
    if (!entries.length) catalogue.put(10, 'NO PRODUCTS FILED IN THIS DIVISION.');
    if (index > 0) catalogue.option(19, 'P', 'Previous page', `${category}_${index - 1}`);
    if (index + 1 < count) catalogue.option(21, 'N', 'Next page', `${category}_${index + 1}`);
    catalogue.back('home');
  }
}

for (const project of products) {
  const sheet = page(project.screen, clip(display(project.name), 36));
  const label = categories.find(([id]) => id === project.category)[1];
  sheet.put(6, label);
  sheet.rule(7);
  const description = wrap(project.description);
  if (description.length > 6) description[5] = description[5].slice(0, 33).trimEnd() + '...';
  description.slice(0, 6).forEach((line, index) => sheet.put(9 + index, line));
  const release = project.release;
  const version = release ? `${release.preview ? 'PREVIEW' : 'RELEASE'} ${display(release.tag)}` : 'NO PUBLISHED GITHUB RELEASE';
  wrap(version).slice(0, 2).forEach((line, index) => sheet.put(16 + index, line));
  sheet.option(19, '1', 'Open source repository', project.sourceId, true);
  if (release) sheet.option(21, '2', project.download ? 'Download release' : 'Open release notes', project.releaseId, true);
  sheet.back(productBack.get(project.screen));
}

const archives = page('archives', 'GitHub Source Archives');
archives.put(7, 'PUBLIC REPOSITORIES / VOCCCCC');
archives.put(9, 'PRODUCT RECORDS INCLUDE SOURCE');
archives.put(10, 'AND PUBLISHED RELEASE LINKS.');
archives.put(13, 'GITHUB.COM/VOCCCCC');
archives.option(17, '1', 'Open GitHub profile', 1, true);
archives.back('home');

const corporate = page('corporate', 'Corporate Information');
corporate.put(7, 'SYNDICATE SYSTEMS');
wrap(corporateCopy).forEach((line, index) => corporate.put(9 + index, line));
corporate.put(16, 'S32 GE / SUPER 32 GROOVY EDITION');
corporate.put(18, 'MOS 6502 AT 1 MHZ / 32 KB RAM');
corporate.put(19, '40 X 25 PETSCII DISPLAY');
corporate.back('home');

const boot = page('boot', '', '');
boot.put(3, 'SYNDICATE SYSTEMS', 11);
// The broad brown bands of the supplied mark, drawn with reversed PET spaces.
[
  '       #################',
  '     ##################',
  '    ###################',
  '   ###',
  '  ###',
  '  ###',
  '  ###   ###########',
  '   ##   #############',
  '   #############   ###',
  '     ############  ###',
  '                    ###',
  '                   ####',
  '                   ###',
  ' #####################',
  '####################'
].forEach((line, index) => boot.put(4 + index, line.replaceAll('#', '■'), 8));
boot.put(20, 'S32 GE', 17);
boot.put(21, 'SUPER 32 GROOVY EDITION', 8);
boot.put(23, 'RETURN TO OPEN CATALOGUE', 8);
boot.actions.push({ row: 23, key: 13, kind: 0, target: 'home' });

if (pages.length > 255) throw new Error('PET scene table is full');
const bytes = values => `.byte ${values.join(',')}`;
const assembly = [
  '; Generated from the catalogue snapshot by scripts/build.mjs.',
  `SCENE_BOOT = ${pages.findIndex(p => p.id === 'boot')}`,
  'scenes_lo:', bytes(pages.map(p => `<scene_${p.id}`)),
  'scenes_hi:', bytes(pages.map(p => `>scene_${p.id}`)),
  'actions_lo:', bytes(pages.map(p => `<action_${p.id}`)),
  'actions_hi:', bytes(pages.map(p => `>action_${p.id}`)),
  ...pages.flatMap(({ id, rows, actions }) => [
    `scene_${id}:`, ...rows.map(([offset, cells]) => bytes([cells.length, offset & 255, offset >> 8, ...cells])), bytes([0]),
    `action_${id}:`, ...actions.map(({ row, key, kind, target }) =>
      bytes([key, kind, kind ? target : pages.findIndex(p => p.id === target), row])), bytes([0])
  ])
].join('\n');

const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const directory = categories.map(([id, label]) => {
  const entries = products.filter(product => product.category === id);
  return `<section><h2>${label}</h2>${entries.length ? `<ul class="records">${entries.map(project => `
    <li><h3>${escape(project.name)}</h3><p>${escape(project.description)}</p>
    <div class="record-links"><a href="${escape(project.url)}">Source repository</a>
    ${project.release ? `<a href="${escape(project.releaseURL)}">${project.release.preview ? 'Preview' : 'Release'} ${escape(project.release.tag)}</a>` : '<span>No published GitHub release</span>'}
    ${project.download ? `<a href="${escape(project.download)}">Download release</a>` : ''}</div></li>`).join('')}</ul>` : '<p>No products filed in this division.</p>'}</section>`;
}).join('\n');

await mkdir('.tooling/build', { recursive: true });
await writeFile('.tooling/build/scenes.inc', assembly + '\n');
function run(bin, args) {
  const result = spawnSync(bin, args, { stdio: 'inherit' });
  if (result.error) throw new Error(`Could not run ${bin}. Install cc65 or supply the CA65 and LD65 environment variables.`, { cause: result.error });
  if (result.status !== 0) process.exit(result.status || 1);
}
run(process.env.CA65 || 'ca65', ['-I', '.tooling/build', 'pet/catalogue.s', '-o', '.tooling/build/catalogue.o']);
run(process.env.LD65 || 'ld65', ['-C', 'pet/pet.cfg', '.tooling/build/catalogue.o', '-o', '.tooling/build/syndicate.prg']);
run(process.env.CA65 || 'ca65', ['pet/firmware.s', '-o', '.tooling/build/firmware.o']);
run(process.env.LD65 || 'ld65', ['-C', 'pet/firmware.cfg', '.tooling/build/firmware.o', '-o', '.tooling/build/firmware.bin']);
await copyFile('.tooling/build/syndicate.prg', 'site/syndicate.prg');
await copyFile('.tooling/build/firmware.bin', 'site/firmware.bin');
await copyFile('catalogue/projects.json', 'site/catalogue.json');
await writeFile('site/links.js', `// Generated from catalogue/projects.json.\nexport default ${JSON.stringify(links)};\n`);
const directoryTemplate = await readFile('scripts/directory.html', 'utf8');
await writeFile('site/directory.html', directoryTemplate.replace('<!-- PROJECT RECORDS -->', () => directory));
console.log(`Built ${pages.length} PET screens and ${products.length} product records.`);
