#!/usr/bin/env node
// Writes src/components/Limits/data.js, the data of the "Limitations" page, from the tables of the
// two support pages and from two files written by hand:
//
//   Limits/pages.json   the limits that no function shows, one record for each
//   Limits/same.json    the limits that the tables say in more than one way, each with the words of the page
//
//   node scripts/limits.mjs            write data.js
//   node scripts/limits.mjs --check    exit 1 when data.js is not what a write gives
//
// The page lists limits of Orivon's own parts: the browser, orivon-shim, its host for WebAssembly programs
// and orivon-sdk. A package, an app or a plugin is named as an example (`example`, `packages`), never as a
// limit of its own.
//
// A `partial` or `unsupported` row with no `limit` and `fix` stops the script. Plain Node.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const path = (relative) => fileURLToPath(new URL(`../src/components/${relative}`, import.meta.url));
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
  ['linux', 'Programs compiled to WebAssembly'],
  ['browser', 'The browser itself'],
];
const GROUP_KEYS = new Set(GROUPS.map(([key]) => key));

// Modules that give the same functions under two names share one part of the page. Any other has its own.
const FAMILIES = [
  ['fs', 'fs/promises'],
  ['dns', 'dns/promises'],
  ['http', '_http_agent', '_http_client', '_http_server', '_http_common'],
  ['https', 'tls', '_tls_common', '_tls_wrap'],
  ['util', 'util/types', 'sys'],
  ['assert', 'assert/strict'],
  ['inspector', 'inspector/promises'],
  ['electron.BrowserWindow', 'electron.BaseWindow'],
  ['electron.webContents', 'webview', 'electron.webFrame', 'electron.webFrameMain'],
  ['electron.Menu', 'electron.MenuItem'],
];
const partOf = (name) => (FAMILIES.find((family) => family.includes(name)) ?? [name]).join(', ');

// What a row of `<webview>` starts with where it holds only for a guest that shows a page of the app's own.
const OWN_PAGE = /^In a page of the app's own, /;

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

function checkRecord(record, fields, where) {
  checkLimit(record, where);
  if (!GROUP_KEYS.has(record.group)) fail(`${where}: group ${JSON.stringify(record.group)} is not one of the page.`);
  for (const key of Object.keys(record)) if (!fields.includes(key)) fail(`${where}: no field is called ${JSON.stringify(key)}.`);
}

function recordItems(records) {
  return records.map((r, i) => {
    const where = `pages.json, record ${i + 1}`;
    checkRecord(r, ['group', 'what', 'limit', 'fix', 'instead', 'example', 'packages'], where);
    if (typeof r.what !== 'string' || !r.what.trim()) fail(`${where}: no "what".`);
    for (const line of r.packages ?? []) {
      if (!Array.isArray(line.names) || line.names.length === 0 || !line.instead) fail(`${where}: a line of "packages" needs "names" and "instead".`);
    }
    return { ...r, sub: '', text: [r.what] };
  });
}

// same.json as a map from the words of a limit to the rules that take it. A limit that says two things is in
// the `from` of two rules, and is two entries.
function rulesOf(same) {
  const rules = new Map();
  same.forEach((rule, i) => {
    checkRecord(rule, ['group', 'limit', 'fix', 'from', 'sub', 'what', 'instead', 'example'], `same.json, rule ${i + 1}`);
    for (const said of new Set([rule.limit, ...(rule.from ?? [])].map(words))) {
      const key = `${rule.group} ${said}`;
      rules.set(key, [...(rules.get(key) ?? []), rule]);
    }
  });
  return rules;
}

// One entry per limit. Rows that say one limit are one entry, whatever their module or part, and it names
// them all. `unused` is told each wording of same.json that no table has: a sync may have changed it.
export function entries(items, same = [], unused = []) {
  const rules = rulesOf(same);
  const merged = new Map();
  const said = new Set();
  const seen = new Set();

  const add = (item, rule) => {
    const limit = rule?.limit ?? item.limit;
    const fix = rule?.fix ?? item.fix;
    const sub = rule?.sub ?? item.sub;
    const key = JSON.stringify([item.group, fix, words(limit)]);
    let entry = merged.get(key);
    if (!entry) {
      entry = { group: item.group, sub, limit, fix, address: undefined, functions: [], text: [], instead: '', example: '', packages: [] };
      merged.set(key, entry);
    }
    // The address is that of the first row with the very words of the entry, or else of the first row.
    const exact = item.limit === limit;
    if (!entry.address || (exact && !entry.address.exact)) entry.address = { exact, sub, name: rule?.what ?? item.code?.[0] ?? item.text[0] };
    // No name is ever dropped: what two things lose alike is one entry that names both.
    if (item.code) {
      const perModule = item.group === 'node' || item.group === 'electron';
      const own = rule && OWN_PAGE.test(item.limit) && rule.limit !== item.limit;
      const module = !perModule ? '' : own ? `${item.sub}, for a page of the app's own` : item.sub;
      let list = entry.functions.find(([name]) => name === module);
      if (!list) entry.functions.push((list = [module, []]));
      for (const name of item.code) if (!list[1].includes(name)) list[1].push(name);
    }
    for (const name of [...(rule?.what ? [rule.what] : []), ...(item.text ?? [])]) if (!entry.text.includes(name)) entry.text.push(name);
    for (const field of ['instead', 'example']) entry[field] ||= rule?.[field] ?? item[field] ?? '';
    entry.packages.push(...(item.packages ?? []));
  };

  for (const item of items) {
    const record = item.sub === '';
    // A record that says what a function already says is left out.
    if (record && said.has(words(item.limit))) continue;
    if (!record) said.add(words(item.limit));
    const key = `${item.group} ${words(item.limit)}`;
    const found = record ? undefined : rules.get(key);
    if (found) seen.add(key);
    for (const rule of found ?? [undefined]) add(item, rule);
  }
  for (const rule of same) {
    for (const text of rule.from ?? [rule.limit]) if (!seen.has(`${rule.group} ${words(text)}`)) unused.push(text);
  }

  const ids = new Set();
  return [...merged.values()].map((entry) => {
    // The address follows from what the entry says, so it stays when other entries come and go.
    const { sub, name } = entry.address;
    const hash = createHash('sha256').update(JSON.stringify([entry.group, sub, entry.limit])).digest('hex').slice(0, 6);
    let id = `${entry.group}-${slug(name)}-${hash}`;
    while (ids.has(id)) id += 'x';
    ids.add(id);
    // Modules that lose the same functions are named together.
    const functions = [];
    for (const [module, names] of entry.functions) {
      const alike = functions.find((one) => one[1].join() === names.join());
      if (alike) alike[0].push(module);
      else functions.push([module === '' ? [] : [module], names]);
    }
    return { id, ...entry, part: entry.sub === '' ? '' : partOf(entry.sub), functions };
  });
}

export function dataSource(all) {
  const lines = [
    '// Generated by scripts/limits.mjs from the support tables, pages.json and same.json. Do not edit it by hand.',
    '',
    '// A group is [key, title, parts]; a part is [title, entries]; an entry is',
    '// [id, functions, names, what is missing, fix, what to do instead, example, packages], with the empty ones at its',
    '// end left out. `functions` is a list of [modules, functions], `packages` of [packages, what to do instead].',
    'export const GROUPS = [',
  ];
  for (const [key, title] of GROUPS) {
    // What no part holds comes first.
    const parts = new Map([['', []]]);
    for (const e of all.filter((entry) => entry.group === key)) {
      if (!parts.has(e.part)) parts.set(e.part, []);
      const row = [e.id, e.functions, e.text, e.limit, e.fix, e.instead, e.example, e.packages.map((line) => [line.names, line.instead])];
      while (row.at(-1).length === 0) row.pop();
      parts.get(e.part).push(row);
    }
    if (parts.get('').length === 0) parts.delete('');
    if (parts.size === 0) continue;
    lines.push(`  [${JSON.stringify(key)}, ${JSON.stringify(title)}, [`);
    for (const [part, list] of parts) {
      lines.push(`    [${JSON.stringify(part)}, [`);
      for (const e of list) lines.push(`      ${JSON.stringify(e)},`);
      lines.push('    ]],');
    }
    lines.push('  ]],');
  }
  lines.push('];', '');
  return lines.join('\n');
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
  const unused = [];
  const all = entries([...functionItems(tables.support, waiting), ...linuxItems(tables.wasix, tables.linux), ...recordItems(tables.pages)], tables.same, unused);
  return { all, waiting, unused };
}

function main(args) {
  const checking = args[0] === '--check';
  if (args.length > (checking ? 1 : 0)) {
    console.error('Usage: node scripts/limits.mjs [--check]');
    return 2;
  }
  const { all, waiting, unused } = build({
    support: readJson(path('NodeSupport/support.json')),
    wasix: readJson(path('NodeSupport/wasix-support.json')),
    linux: readJson(path('LinuxSupport/table.json')),
    pages: readJson(path('Limits/pages.json')),
    same: readJson(path('Limits/same.json')),
  });
  for (const [runtime, count] of Object.entries(waiting)) {
    console.warn(`WARNING: support.json files no limit for ${runtime} yet: ${count} limited functions are NOT on the page.`);
  }
  for (const text of unused) console.warn(`WARNING: same.json takes a limit that no table has now: ${text}`);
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
