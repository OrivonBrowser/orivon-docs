#!/usr/bin/env node
// Writes src/components/Limits/data.js, the data of the "Limitations" page, from the tables of the
// two support pages and from Limits/pages.json (the limits that no function shows).
//
//   node scripts/limits.mjs                       write data.js
//   node scripts/limits.mjs --check               exit 1 when data.js is not what a write gives
//   node scripts/limits.mjs --pages <file>...     rebuild pages.json from record files, then write
//
// A record file is a JSON array, or an object with `records` or `packages`. A record gives `limit`
// (or `sees`), `fix`, and `area` with `what` (or `does`), or a package `name`. The files given are
// all of pages.json: name every one each time.
//
// A `partial` or `unsupported` row with no `limit` and `fix` stops the script. Plain Node.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const path = (relative) => fileURLToPath(new URL(`../src/components/${relative}`, import.meta.url));
const PAGES = path('Limits/pages.json');
const DATA = path('Limits/data.js');

const FIXES = ['can', 'core', 'unknown', 'browser', 'rule'];

// The groups of the page, in its order.
export const GROUPS = [
  ['page', 'The page and its content policy'],
  ['files', 'Files and storage'],
  ['network', 'Network'],
  ['windows', 'Windows and the tab'],
  ['media', 'Sound, camera and screen'],
  ['background', 'Background and closing'],
  ['packages', 'Packages and add-ons'],
  ['building', 'Building'],
  ['node', 'Node functions'],
  ['electron', 'Electron functions'],
  ['linux', 'Linux programs'],
  ['java', 'Java'],
  ['bare', 'Bare and Pear'],
  ['browser', 'The browser itself'],
];
const GROUP_KEYS = new Set(GROUPS.map(([key]) => key));

const BEHAVIOUR_LEVEL = { works: 'full', partial: 'partial', different: 'different', inert: 'partial', rejects: 'unsupported', throws: 'unsupported' };
const LIMITED = new Set(['partial', 'unsupported', 'none']);

export class LimitsError extends Error {}
const fail = (message) => {
  throw new LimitsError(message);
};

// The words of a limit, for telling that two sources say the same one.
const words = (text) => text.toLowerCase().replace(/[`'".,;:()]/g, '').replace(/\s+/g, ' ').trim();
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'limit';

function checkLimit(row, where) {
  if (typeof row.limit !== 'string' || !row.limit.trim()) fail(`${where}: a limited row with no "limit".`);
  if (!FIXES.includes(row.fix)) fail(`${where}: "fix" is ${JSON.stringify(row.fix)}, not one of ${FIXES.join(', ')}.`);
}

// A row of any table as a limit, or null when it is not one. `security` rows count when they say
// what is lost.
function limitOf(row, level, where) {
  if (!LIMITED.has(level) && row.limit === undefined) return null;
  checkLimit(row, where);
  return { limit: row.limit, fix: row.fix };
}

// Node and Electron. A table that names no limit at all for a runtime is one written before limits
// were filed for it: its rows cannot be listed, and the caller is told how many there are.
function functionItems(table, waiting) {
  const items = [];
  for (const runtime of ['node', 'electron']) {
    const modules = table.modules.filter((mod) => mod.runtime === runtime);
    const level = (row) => row.level ?? BEHAVIOUR_LEVEL[row.behaviour];
    const filed = modules.some((mod) => mod.rows.some((row) => row.limit !== undefined));
    for (const mod of modules) {
      for (const row of mod.rows) {
        if (!filed) {
          if (LIMITED.has(level(row))) waiting[runtime] = (waiting[runtime] ?? 0) + row.members.length;
          continue;
        }
        const found = limitOf(row, level(row), `support.json, ${mod.name}, ${row.members[0]}`);
        if (found) items.push({ group: runtime, sub: mod.name, code: row.members, ...found });
      }
    }
    const missing = table.missing[runtime];
    if (missing.length > 0) {
      const limit = runtime === 'node' ? 'No part of these modules exists: importing one fails the build.' : 'Can be imported, and throws an error that names it when it is used.';
      items.push({ group: runtime, sub: 'Missing whole', code: missing, limit, fix: 'unknown' });
    }
  }
  return items;
}

function linuxItems(wasix, linux) {
  const items = [];
  const take = (rows, sub, where) => {
    for (const row of rows) {
      const names = row.members ?? row.items;
      const found = limitOf(row, row.level, `${where}, ${sub}, ${names[0]}`);
      if (found) items.push({ group: 'linux', sub, ...(row.members ? { code: names } : { text: names }), ...found });
    }
  };
  for (const topic of linux.limits) take(topic.rows, topic.name, 'table.json');
  for (const [part, title] of [['functions', 'Functions'], ['options', 'Options'], ['behaviour', 'Behaviour'], ['paths', 'Files'], ['headers', 'Headers'], ['spawn', 'Options of spawn']]) {
    for (const topic of linux[part]) take(topic.rows, `${title}: ${topic.name}`, 'table.json');
  }
  for (const group of wasix.groups) take(group.rows, `WASIX: ${group.name}`, 'wasix-support.json');
  return items;
}

function recordItems(records) {
  return records.map((r, i) => {
    checkLimit(r, `pages.json, record ${i + 1}`);
    if (!GROUP_KEYS.has(r.group)) fail(`pages.json, record ${i + 1}: group ${JSON.stringify(r.group)} is not one of the page.`);
    return { group: r.group, sub: '', ...(r.names ? { code: r.names } : { text: [r.what] }), limit: r.limit, fix: r.fix, instead: r.instead };
  });
}

// One entry per limit. Node and Electron merge within a module; the other groups across their
// parts. A record that says what a function already says is left out.
export function entries(items) {
  const merged = new Map();
  const said = new Set();
  for (const item of items) {
    const perModule = item.group === 'node' || item.group === 'electron';
    // What to do instead is part of the entry of a package or an add-on: two that fail alike may have two ways round.
    const key = JSON.stringify([item.group, perModule ? item.sub : '', item.fix, words(item.limit), item.group === 'packages' || item.group === 'bare' ? (item.instead ?? '') : '']);
    const record = item.sub === '';
    if (record && !merged.has(key) && said.has(words(item.limit))) continue;
    if (!record) said.add(words(item.limit));
    let entry = merged.get(key);
    if (!entry) {
      entry = { group: item.group, sub: item.sub, code: [], text: [], limit: item.limit, fix: item.fix, instead: '' };
      merged.set(key, entry);
    }
    // No name is ever dropped: what two things lose alike is one entry that names both.
    for (const list of ['code', 'text']) for (const name of item[list] ?? []) if (!entry[list].includes(name)) entry[list].push(name);
    entry.instead ||= item.instead ?? '';
  }
  const ids = new Set();
  return [...merged.values()].map((entry) => {
    // The address follows from what the entry says, so it stays when other entries come and go.
    const hash = createHash('sha256').update(JSON.stringify([entry.group, entry.sub, entry.limit])).digest('hex').slice(0, 6);
    let id = `${entry.group}-${slug(entry.code[0] ?? entry.text[0])}-${hash}`;
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return { id, ...entry };
  });
}

export function dataSource(all) {
  const lines = [
    '// Generated by scripts/limits.mjs from the support tables and pages.json. Do not edit it by hand.',
    '',
    '// A group is [key, title, parts]; a part is [title, entries]; an entry is',
    "// [id, functions, names, what is missing, fix, what to do instead].",
    'export const GROUPS = [',
  ];
  for (const [key, title] of GROUPS) {
    const subs = new Map();
    for (const e of all.filter((entry) => entry.group === key)) {
      if (!subs.has(e.sub)) subs.set(e.sub, []);
      subs.get(e.sub).push([e.id, e.code, e.text, e.limit, e.fix, e.instead]);
    }
    if (subs.size === 0) continue;
    lines.push(`  [${JSON.stringify(key)}, ${JSON.stringify(title)}, [`);
    for (const [sub, list] of subs) {
      lines.push(`    [${JSON.stringify(sub)}, [`);
      for (const e of list) lines.push(`      ${JSON.stringify(e)},`);
      lines.push('    ]],');
    }
    lines.push('  ]],');
  }
  lines.push('];', '');
  return lines.join('\n');
}

// ---------- Record files ----------

const AREA_GROUP = {
  'web3sites': 'page', 'page': 'page', 'web-api': 'page', 'permissions': 'page', 'workers': 'page', 'frames': 'page', 'limits': 'page', 'other': 'page',
  'files': 'files', 'storage': 'files',
  'network': 'network', 'orivon.fetch': 'network', 'orivon.resolve': 'network',
  'windows': 'windows', 'media': 'media', 'background': 'background',
  'packages': 'packages', 'building': 'building', 'sizes': 'building', 'frameworks': 'building',
  'node': 'node', 'electron': 'electron', 'porting': 'electron',
  'linux programs': 'linux', 'graphics': 'linux', 'java': 'java', 'bare': 'bare', 'bare and pear': 'bare',
  'verification': 'browser', 'not built yet': 'browser', 'browser': 'browser',
};

// Records of the pages whose area does not say which group they belong to. In those records,
// "Packages" are the browser's own installers.
const PAGE_RECORDS = {
  'Packages/Code signing': 'browser', 'Packages/Linux signing': 'browser', 'Packages/Updates': 'browser',
  'Web3sites/Native modules and programs': 'packages', 'Web3sites/Wallet': 'browser',
  'Web3sites/Modules with no row': 'building', 'Web3sites/Picked files': 'files', 'Web3sites/Tray': 'windows',
  'Web3sites/Permission detection': 'building', 'Web3sites/Wildcard permissions': 'network',
  'Web3sites/Server ports': 'network', 'Web3sites/One-interface servers': 'network',
  'Porting/webSecurity: false': 'page', 'Porting/Discovery permission': 'building',
  'Porting/Frame with another origin': 'windows', 'Porting/Native addons': 'packages',
  'Porting/Windows without a click': 'windows', 'Porting/Background running': 'background',
  'Porting/Low ports': 'network', 'Porting/Closing events': 'background', 'Porting/IPC between windows': 'windows',
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function groupOf(record, what) {
  const known = PAGE_RECORDS[`${record.area}/${what}`];
  if (known) return known;
  const group = AREA_GROUP[text(record.area).toLowerCase()];
  const all = `${record.id ?? ''} ${what}`;
  if (/\b(bare|pear)\b/i.test(all) && group !== 'node' && group !== 'electron') return 'bare';
  if (group === 'windows' && /\b(background|closing|closed|sleep|startup|login)\b/i.test(all)) return 'background';
  return group ?? fail(`A record has the area ${JSON.stringify(record.area)}, which no group takes: ${what}.`);
}

const unmeasured = (measured) => measured === false || measured === null || /^(no$|false$|not measured)/i.test(text(measured));

export function pageRecords(files) {
  const records = [];
  const seen = new Map();
  for (const { name, json } of files) {
    const list = Array.isArray(json) ? json : (json.records ?? json.packages);
    if (!Array.isArray(list)) fail(`${name} holds no list of records.`);
    const packages = list.some((r) => r.area === undefined);
    for (const r of list) {
      // A package with no limit is not one; a record already on a support page is listed from there.
      if (packages ? !text(r.limit) : r.on_page) continue;
      const what = text(r.what) || text(r.does) || text(r.name) || text(r.package);
      let limit = text(r.limit) || text(r.sees);
      // A note about a page of these docs, not about Orivon.
      if (!what || !limit || /this is stale/i.test(limit)) continue;
      // A measured record says so or says nothing; one that was not says it in plain sight.
      if ('measured' in r && unmeasured(r.measured)) limit = `${limit.replace(/\.?$/, '.')} Not measured.`;
      const record = {
        group: packages ? 'bare' : groupOf(r, what),
        what: packages ? `\`${what}\`` : what,
        limit: limit.replace(/\.?$/, '.'),
        fix: FIXES.includes(r.fix) ? r.fix : 'unknown',
      };
      const instead = text(r.instead) || text(r.workaround);
      if (instead) record.instead = instead;
      // Packages that fail alike, with the same way round, are one record that names them all.
      const depends = /^Depends on (\S+)$/.exec(what)?.[1];
      const key = depends === undefined ? `${words(what)} ${words(record.limit)}` : JSON.stringify([words(record.limit), record.fix, instead]);
      const same = seen.get(key);
      if (same !== undefined) {
        if (depends !== undefined) same.names.push(depends);
        continue;
      }
      if (depends !== undefined) { record.names = [depends]; record.what = 'Packages'; }
      seen.set(key, record);
      records.push(record);
    }
  }
  return records;
}

// ---------- The command ----------

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return fail(`Cannot read ${file}: ${error.message}`);
  }
};

export function build(tables) {
  const waiting = {};
  const all = entries([...functionItems(tables.support, waiting), ...linuxItems(tables.wasix, tables.linux), ...recordItems(tables.pages)]);
  return { all, waiting };
}

function main(args) {
  const checking = args[0] === '--check';
  const pages = args[0] === '--pages';
  if (pages ? args.length < 2 : args.length > (checking ? 1 : 0)) {
    console.error('Usage: node scripts/limits.mjs [--check | --pages <file>...]');
    return 2;
  }
  if (pages) {
    const records = pageRecords(args.slice(1).map((name) => ({ name, json: readJson(name) })));
    writeFileSync(PAGES, `[\n${records.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n]\n`);
    console.log(`Wrote src/components/Limits/pages.json: ${records.length} records.`);
  }
  const { all, waiting } = build({
    support: readJson(path('NodeSupport/support.json')),
    wasix: readJson(path('NodeSupport/wasix-support.json')),
    linux: readJson(path('LinuxSupport/table.json')),
    pages: readJson(PAGES),
  });
  for (const [runtime, count] of Object.entries(waiting)) {
    console.warn(`WARNING: support.json files no limit for ${runtime} yet: ${count} limited functions are NOT on the page.`);
  }
  const source = dataSource(all);
  if (checking) {
    let current = '';
    try {
      current = readFileSync(DATA, 'utf8').replace(/\r\n/g, '\n');
    } catch {}
    if (current === source) {
      console.log('src/components/Limits/data.js follows from the tables.');
      return 0;
    }
    console.error('src/components/Limits/data.js is not what the tables give. Run `node scripts/limits.mjs`.');
    return 1;
  }
  writeFileSync(DATA, source);
  console.log(`Wrote src/components/Limits/data.js: ${all.length} limits.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof LimitsError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
