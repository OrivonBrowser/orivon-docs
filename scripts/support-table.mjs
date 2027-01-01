#!/usr/bin/env node
// Writes the data of the two support pages, in src/components/NodeSupport/, from copies in the same
// folder of the two support tables that orivon-shim ships:
//
//   "Supported functions"          data.js        from support.json, the one orivon-sdk's report reads
//   "WASIX support"                wasix-data.js  from wasix-support.json, the shim's wasi/support.json
//
//   node scripts/support-table.mjs --sync <support.json>   copy a table in (either one), then write
//   node scripts/support-table.mjs                         write both data files from the copies
//   node scripts/support-table.mjs --check                 exit 1 when one is not what a write gives
//
// The same table always gives the same bytes. Reads nothing outside this repository but the file
// given to --sync. Plain Node, no dependencies.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FOLDER = new URL('../src/components/NodeSupport/', import.meta.url);
const TABLE = fileURLToPath(new URL('support.json', FOLDER));
const DATA = fileURLToPath(new URL('data.js', FOLDER));
const WASIX_TABLE = fileURLToPath(new URL('wasix-support.json', FOLDER));
const WASIX_DATA = fileURLToPath(new URL('wasix-data.js', FOLDER));
const SCHEMA = 1;
const FIXES = ['can', 'core', 'unknown', 'browser', 'rule'];

// The page's levels, in the order of the legend, the bars and the lists. `key` is the table's
// level as the page names it: the table's `unsupported` is the page's `none`.
const STATUSES = [
  { level: 'full', key: 'full', label: 'Full', means: 'Works as it does in Node or Electron.' },
  { level: 'partial', key: 'partial', label: 'Limited', means: 'Works, and you lose something: the line says what.' },
  { level: 'different', key: 'different', label: 'Different', means: 'Does the whole job another way. You lose nothing.' },
  { level: 'security', key: 'security', label: 'Security', means: 'Works, but something other than your code, Node or Electron does the sensitive part. Read the note before you rely on it.' },
  { level: 'unsupported', key: 'none', label: 'Unsupported', means: 'Throws an error that names it, rejects with one, or reads undefined.' },
];
const KEY = Object.fromEntries(STATUSES.map((s) => [s.level, s.key]));
const ORDER = Object.fromEntries(STATUSES.map((s, i) => [s.key, i]));

// An Electron row may leave `level` out where its `behaviour` gives it. A written level wins.
const BEHAVIOUR_LEVEL = {
  works: 'full',
  partial: 'partial',
  different: 'different',
  inert: 'partial',
  rejects: 'unsupported',
  throws: 'unsupported',
};

// An export with no working function is one row of the `electron` module, the way the page shows
// every export by name: the exports `missing.electron` names, which no row speaks for, and a
// module of the table whose every row is unsupported. Each can still be imported.
const ELECTRON_MISSING_NOTE = 'Can be imported by name, and throws an error that names it when it is used.';
const EXPORT_OF = 'electron.';
// The order of the exports in that row: by name, capitals beside their small letters, the same on every machine.
const byName = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : a < b ? -1 : a > b ? 1 : 0);

class TableError extends Error {}

function fail(message) {
  throw new TableError(message);
}

function isText(value) {
  return typeof value === 'string';
}

function isTextList(value) {
  return Array.isArray(value) && value.every(isText);
}

function parseTable(text, source) {
  let table;
  try {
    table = JSON.parse(text);
  } catch (error) {
    fail(`${source} is not JSON: ${error.message}`);
  }
  if (table === null || typeof table !== 'object') fail(`${source} holds no table.`);
  if (table.schema !== SCHEMA) {
    fail(`${source} has schema ${JSON.stringify(table.schema)}; this script reads schema ${SCHEMA} only.`);
  }
  return table;
}

const isWasix = (table) => Object.hasOwn(table, 'wasix');

// Parses the WASIX table and refuses one this script cannot read, naming what is wrong.
function readWasixTable(text, source) {
  const table = parseTable(text, source);
  if (!isText(table.wasix)) fail(`${source} lacks the "wasix" version.`);
  if (!Array.isArray(table.groups)) fail(`${source} lacks "groups".`);
  for (const group of table.groups) {
    const where = `${source}, group ${JSON.stringify(group?.name)}`;
    if (!isText(group?.name) || !group.name || !isText(group.about)) fail(`${where}: no name or no "about".`);
    checkRows(group.rows, where);
  }
  return table;
}

function checkRows(rows, where) {
  if (!Array.isArray(rows)) fail(`${where}: no rows.`);
  rows.forEach((row, i) => {
    const at = `${where}, row ${i + 1}`;
    if (!pageLevel(row)) fail(`${at}: level ${JSON.stringify(row?.level ?? row?.behaviour)} is not one the page shows.`);
    if (!isTextList(row.members) || row.members.length === 0) fail(`${at}: no members.`);
    const bad = row.members.find((m) => !m || m.includes(','));
    if (bad !== undefined) fail(`${at}: member ${JSON.stringify(bad)} cannot be listed.`);
    if (!isText(row.note)) fail(`${at}: "note" is not text.`);
    // What a limited row must say is checked by limits.mjs; what one says must be readable here.
    if (row.limit !== undefined && (!isText(row.limit) || !FIXES.includes(row.fix))) fail(`${at}: "limit" or "fix" cannot be shown.`);
  });
}

// Parses a table and refuses one this script cannot read, naming what is wrong.
function readTable(text, source) {
  const table = parseTable(text, source);
  if (!isText(table.node) || !isText(table.electron)) fail(`${source} lacks the "node" or "electron" version.`);
  if (!Array.isArray(table.modules)) fail(`${source} lacks "modules".`);
  if (!table.missing || !isTextList(table.missing.node) || !isTextList(table.missing.electron)) {
    fail(`${source} lacks "missing.node" or "missing.electron".`);
  }
  const unlistable = table.missing.electron.find((name) => !name || name.includes(','));
  if (unlistable !== undefined) fail(`${source}, missing.electron: ${JSON.stringify(unlistable)} cannot be listed.`);
  const names = new Set();
  for (const mod of table.modules) {
    const where = `${source}, module ${JSON.stringify(mod?.name)}`;
    if (mod?.runtime !== 'node' && mod?.runtime !== 'electron') fail(`${where}: runtime is neither "node" nor "electron".`);
    if (!isText(mod.name) || !mod.name) fail(`${where}: no name.`);
    if (names.has(mod.name)) fail(`${where}: the name is used twice.`);
    names.add(mod.name);
    if (!isText(mod.about)) fail(`${where}: "about" is not text.`);
    checkRows(mod.rows, where);
  }
  return table;
}

function pageLevel(row) {
  const level = row?.level ?? BEHAVIOUR_LEVEL[row?.behaviour];
  return Object.hasOwn(KEY, level) ? KEY[level] : undefined;
}

// One page row per level, note and limit: rows of a module that share them read as one line. Lines
// follow the order of the levels, and within a level the order of the table.
function pageRows(rows) {
  const lines = new Map();
  for (const row of rows) {
    const key = pageLevel(row);
    const id = JSON.stringify([key, row.note, row.limit, row.fix]);
    if (!lines.has(id)) lines.set(id, { key, members: [], note: row.note, limit: row.limit, fix: row.fix });
    lines.get(id).members.push(...row.members);
  }
  return [...lines.values()].sort((a, b) => ORDER[a.key] - ORDER[b.key]);
}

function pageModules(table, runtime) {
  const listed = table.modules
    .filter((mod) => mod.runtime === runtime)
    .map((mod) => ({ name: mod.name, about: mod.about, rows: [...mod.rows] }));
  if (runtime !== 'electron') return listed.map((mod) => ({ ...mod, rows: pageRows(mod.rows) }));
  const whole = (mod) => mod.name.startsWith(EXPORT_OF) && mod.rows.length > 0 && mod.rows.every((row) => pageLevel(row) === KEY.unsupported);
  const modules = listed.filter((mod) => !whole(mod));
  const names = [...table.missing.electron, ...listed.filter(whole).map((mod) => mod.name.slice(EXPORT_OF.length))];
  if (names.length > 0) {
    let bare = modules.find((mod) => mod.name === 'electron');
    if (!bare) {
      bare = { name: 'electron', about: '', rows: [] };
      modules.unshift(bare);
    }
    bare.rows.push({ level: 'unsupported', members: names.sort(byName), note: ELECTRON_MISSING_NOTE });
  }
  return modules.map((mod) => ({ ...mod, rows: pageRows(mod.rows) }));
}

const text = (value) => JSON.stringify(value);

function modulesSource(modules) {
  const lines = ['['];
  for (const mod of modules) {
    lines.push('  {', `    name: ${text(mod.name)},`, `    about: ${text(mod.about)},`, '    rows: [');
    for (const row of mod.rows) {
      const limit = row.limit === undefined ? '' : `, ${text(row.limit)}, ${text(row.fix)}`;
      lines.push(`      [${text(row.key)}, ${text(row.members.join(', '))}, ${text(row.note)}${limit}],`);
    }
    lines.push('    ],', '  },');
  }
  lines.push(']');
  return lines.join('\n');
}

function listSource(names) {
  return names.length === 0 ? '[]' : `[\n${names.map((n) => `  ${text(n)},`).join('\n')}\n]`;
}

function statusesSource() {
  const rows = STATUSES.map((s) => `  {key: ${text(s.key)}, label: ${text(s.label)}, means: ${text(s.means)}},`);
  return `[\n${rows.join('\n')}\n]`;
}

// What the page's component reads besides the data. Written as it is, every time.
const HELPERS = `// Each runtime with its own modules, in the order the page shows them.
export const RUNTIMES = [
  {key: 'node', label: 'Node', version: NODE_VERSION, modules: MODULES, missing: MISSING_MODULES},
  {key: 'electron', label: 'Electron', version: ELECTRON_VERSION, modules: ELECTRON_MODULES, missing: ELECTRON_MISSING},
];

export const ALL_MODULES = RUNTIMES.flatMap((runtime) => runtime.modules);
export const ALL_MISSING = RUNTIMES.flatMap((runtime) => runtime.missing);

const split = (names) => names.split(',').map((n) => n.trim()).filter(Boolean);

// Every function as one flat record, for search and for counting.
export const FUNCTIONS = ALL_MODULES.flatMap((mod) =>
  mod.rows.flatMap(([status, names, note]) =>
    split(names).map((fn) => ({module: mod.name, fn, status, note})),
  ),
);

export function namesOf(row) {
  return split(row[1]);
}

export function countByStatus(records) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s.key, 0]));
  for (const r of records) counts[r.status]++;
  return counts;
}
`;

// The whole of data.js for a table.
function dataSource(table) {
  return `// Generated by scripts/support-table.mjs from support.json in this folder, a copy of the support
// table of orivon-shim. Do not edit it by hand. To refresh both files:
//   node scripts/support-table.mjs --sync <the support.json of orivon-shim>

export const NODE_VERSION = ${text(table.node)};
export const ELECTRON_VERSION = ${text(table.electron)};

// Order matters: it is the order of the legend, the bars and the lists.
export const STATUSES = ${statusesSource()};

// A row is [status, 'names, comma separated', 'note'], and where something is lost also 'limit', 'fix'.
export const MODULES = ${modulesSource(pageModules(table, 'node'))};

// No part of these exists: importing one fails the build.
export const MISSING_MODULES = ${listSource(table.missing.node)};

export const ELECTRON_MODULES = ${modulesSource(pageModules(table, 'electron'))};

// Every export of Electron can be imported: one with no row is a row of \`electron\`.
export const ELECTRON_MISSING = [];

${HELPERS}`;
}

// The whole of wasix-data.js for a table.
function wasixDataSource(table) {
  const groups = table.groups.map((group) => ({ name: group.name, about: group.about, rows: pageRows(group.rows) }));
  return `// Generated by scripts/support-table.mjs from wasix-support.json in this folder, a copy of the WASIX
// support table of orivon-shim (its wasi/support.json). Do not edit it by hand. To refresh both files:
//   node scripts/support-table.mjs --sync <the wasi/support.json of orivon-shim>

export const WASIX_VERSION = ${text(table.wasix)};

// A row is [status, 'names, comma separated', 'note'], and where something is lost also 'limit', 'fix'.
export const WASIX_GROUPS = ${modulesSource(groups)};
`;
}

// The first line where two texts differ, for a reader to find it.
function firstDifference(expected, actual) {
  const want = expected.split('\n');
  const have = actual.split('\n');
  for (let i = 0; i < Math.max(want.length, have.length); i++) {
    if (want[i] === have[i]) continue;
    const clip = (line) => (line === undefined ? '(no line)' : line.length > 160 ? `${line.slice(0, 157)}...` : line);
    return `line ${i + 1}\n  expected: ${clip(want[i])}\n  found:    ${clip(have[i])}`;
  }
  return 'nowhere';
}

function readFile(path, what) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    fail(`Cannot read ${what}: ${error.code ?? error.message}.`);
  }
}

function check(path, name, from, source) {
  let current;
  try {
    // A checkout that writes CRLF line ends still holds the same file.
    current = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    current = undefined;
  }
  if (current === source) {
    console.log(`${name} follows from ${from}.`);
    return 0;
  }
  console.error(
    current === undefined
      ? `src/components/NodeSupport/${name} is missing.`
      : `src/components/NodeSupport/${name} is not what ${from} gives, from ${firstDifference(source, current)}`,
  );
  console.error('Run `node scripts/support-table.mjs` to write it. It is never edited by hand.');
  return 1;
}

function main(args) {
  const sync = args[0] === '--sync';
  const checking = args[0] === '--check';
  if (sync ? args.length !== 2 : args.length > (checking ? 1 : 0)) {
    console.error('Usage: node scripts/support-table.mjs [--check | --sync <support.json>]');
    return 2;
  }
  if (sync) {
    const copy = readFile(args[1], args[1]);
    const wasix = isWasix(parseTable(copy, args[1]));
    (wasix ? readWasixTable : readTable)(copy, args[1]);
    writeFileSync(wasix ? WASIX_TABLE : TABLE, copy);
    console.log(`Copied ${args[1]} to src/components/NodeSupport/${wasix ? 'wasix-support.json' : 'support.json'}.`);
  }
  const files = [
    [DATA, 'data.js', 'support.json', dataSource(readTable(readFile(TABLE, 'src/components/NodeSupport/support.json'), 'support.json'))],
    [WASIX_DATA, 'wasix-data.js', 'wasix-support.json', wasixDataSource(readWasixTable(readFile(WASIX_TABLE, 'src/components/NodeSupport/wasix-support.json'), 'wasix-support.json'))],
  ];
  if (checking) return Math.max(...files.map(([path, name, from, source]) => check(path, name, from, source)));
  for (const [path, name, , source] of files) {
    writeFileSync(path, source);
    console.log(`Wrote src/components/NodeSupport/${name}.`);
  }
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof TableError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
