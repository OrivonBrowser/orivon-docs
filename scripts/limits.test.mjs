// Run with: node --test scripts/limits.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { LimitsError, build, dataSource } from './limits.mjs';

const none = { limits: [], functions: [], options: [], behaviour: [], paths: [], headers: [], spawn: [] };
const tables = (rows, more = {}) => ({
  support: { missing: { node: [], electron: [] }, modules: [{ runtime: 'node', name: 'fs', rows }] },
  wasix: { groups: [] },
  linux: none,
  pages: [],
  same: [],
  ...more,
});
const row = (level, members, limit, fix) => ({ level, members, ...(limit && { limit }), ...(fix && { fix }) });

test('a limited row is listed, and rows with one limit are one entry', () => {
  const { all } = build(tables([row('partial', ['a'], 'No x.', 'can'), row('unsupported', ['b'], 'No x.', 'can'), row('full', ['c'])]));
  assert.deepEqual(all.map((e) => [e.group, e.functions]), [['node', [[['fs'], ['a', 'b']]]]]);
});

test('a limited row with no limit or no fix stops it', () => {
  const filed = row('partial', ['a'], 'No x.', 'can');
  assert.throws(() => build(tables([filed, row('partial', ['b'])])), LimitsError);
  assert.throws(() => build(tables([row('partial', ['a'], 'No x.')])), LimitsError);
  const linux = { ...none, limits: [{ name: 'T', rows: [{ level: 'none', items: ['y'] }] }] };
  assert.throws(() => build(tables([], { linux })), LimitsError);
});

test('a runtime whose table files no limit yet is counted and left out', () => {
  const { all, waiting } = build(tables([row('partial', ['a', 'b'])]));
  assert.equal(all.length, 0);
  assert.deepEqual(waiting, { node: 2 });
});

test('inert with no level is a limit', () => {
  const { waiting } = build(tables([{ behaviour: 'inert', members: ['a'] }]));
  assert.deepEqual(waiting, { node: 1 });
});

test('a security row counts only when it says what is lost', () => {
  const { all } = build(tables([row('security', ['a']), row('security', ['b'], 'No y.', 'rule')]));
  assert.deepEqual(all.map((e) => e.functions), [[[['fs'], ['b']]]]);
});

test('the same tables give the same bytes, and an entry keeps its address', () => {
  const one = build(tables([row('partial', ['a'], 'No x.', 'can')])).all;
  const two = build(tables([row('partial', ['z'], 'No z.', 'can'), row('partial', ['a'], 'No x.', 'can')])).all;
  assert.equal(dataSource(one), dataSource(build(tables([row('partial', ['a'], 'No x.', 'can')])).all));
  assert.equal(two[1].id, one[0].id);
});

const modules = (...list) => ({ support: { missing: { node: [], electron: [] }, modules: list.map(([runtime, name, rows]) => ({ runtime, name, rows })) } });

test('one limit under two names of a module is one entry, which keeps the address of the first', () => {
  const rows = [row('partial', ['stat', 'lstat'], 'No x.', 'can')];
  const alone = build(tables([], modules(['node', 'fs', rows]))).all;
  const { all } = build(tables([], modules(['node', 'fs', rows], ['node', 'fs/promises', rows], ['node', 'net', [row('partial', ['connect'], 'No x.', 'can')]])));
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].functions, [[['fs', 'fs/promises'], ['stat', 'lstat']], [['net'], ['connect']]]);
  assert.equal(all[0].part, 'fs, fs/promises');
  assert.equal(all[0].id, alone[0].id);
});

test('two labels on one limit stay two entries', () => {
  const { all } = build(tables([row('partial', ['a'], 'No x.', 'can'), row('partial', ['b'], 'No x.', 'core')]));
  assert.deepEqual(all.map((e) => e.fix), ['can', 'core']);
});

test('same.json: two wordings of one limit are one entry, with its words and label, and an example', () => {
  const same = [{ group: 'node', limit: 'No x at all.', fix: 'core', from: ['No x.', 'There is no x.'], example: 'the package `p`.' }];
  const { all, unused } = build(tables([row('partial', ['a'], 'No x.', 'can'), row('partial', ['b'], 'There is no x.', 'core'), row('partial', ['c'], 'No y.', 'can')], { same }));
  assert.deepEqual(all.map((e) => [e.limit, e.fix, e.functions[0][1], e.example]), [
    ['No x at all.', 'core', ['a', 'b'], 'the package `p`.'],
    ['No y.', 'can', ['c'], ''],
  ]);
  assert.deepEqual(unused, []);
});

test('same.json: an entry that takes the words of one row keeps the address that row had', () => {
  const rows = [row('partial', ['a'], 'No x, and no y.', 'can'), row('partial', ['b'], 'No y.', 'can')];
  const before = build(tables(rows)).all.find((e) => e.limit === 'No y.');
  const same = [{ group: 'node', limit: 'No y.', fix: 'can', from: ['No x, and no y.'] }];
  const [after] = build(tables(rows, { same })).all;
  assert.deepEqual(after.functions[0][1], ['a', 'b']);
  assert.equal(after.id, before.id);
});

test('same.json: a limit that says two things is two entries, and each names its functions', () => {
  const same = [
    { group: 'node', limit: 'No x.', fix: 'can', from: ['No x, and no y.'] },
    { group: 'node', limit: 'No y.', fix: 'browser', from: ['No x, and no y.'] },
  ];
  const { all } = build(tables([row('partial', ['a'], 'No x, and no y.', 'can'), row('partial', ['b'], 'No y.', 'browser')], { same }));
  assert.deepEqual(all.map((e) => [e.limit, e.functions[0][1]]), [['No x.', ['a']], ['No y.', ['a', 'b']]]);
});

test('same.json: a rule that takes many modules has a title of its own, above the parts', () => {
  const same = [{ group: 'node', limit: 'No x.', fix: 'can', sub: '', what: 'All of x' }];
  const { all } = build(tables([row('partial', ['a'], 'No x.', 'can')], { same }));
  assert.deepEqual([all[0].part, all[0].text, all[0].functions], ['', ['All of x'], [[['fs'], ['a']]]]);
  assert.match(all[0].id, /^node-all-of-x-/);
});

test('same.json: a wording no table has any more is told, and a rule takes its own group only', () => {
  const same = [{ group: 'linux', limit: 'No z.', fix: 'can', from: ['No x.'] }];
  const { all, unused } = build(tables([row('partial', ['a'], 'No x.', 'can')], { same }));
  assert.equal(all[0].limit, 'No x.');
  assert.deepEqual(unused, ['No x.']);
});

test('a <webview> row that holds for a page of the app says so beside its name', () => {
  const same = [{ group: 'electron', limit: 'It cannot stop.', fix: 'can', from: ["In a page of the app's own, it cannot stop."] }];
  const { all } = build(
    tables([], {
      ...modules(['electron', 'electron.webContents', [row('partial', ['stop'], 'It cannot stop.', 'can')]], ['electron', 'webview', [row('partial', ['stop'], "In a page of the app's own, it cannot stop.", 'can')]]),
      same,
    }),
  );
  assert.deepEqual(all[0].functions, [[['electron.webContents', "webview, for a page of the app's own"], ['stop']]]);
});

test('pages.json: packages and examples reach the page, and a field nobody reads stops it', () => {
  const record = { group: 'packages', what: 'Opens a device', limit: 'No device.', fix: 'core', packages: [{ names: ['usb', '@a/usb'], instead: 'navigator.hid' }] };
  const { all } = build(tables([], { pages: [record] }));
  assert.deepEqual(all[0].packages, record.packages);
  assert.match(dataSource(all), /\[\["usb","@a\/usb"\],"navigator.hid"\]/);
  assert.throws(() => build(tables([], { pages: [{ ...record, exmaple: 'x' }] })), LimitsError);
  assert.throws(() => build(tables([], { pages: [{ ...record, packages: [{ names: ['usb'] }] }] })), LimitsError);
  assert.throws(() => build(tables([], { pages: [{ ...record, group: 'bare' }] })), LimitsError);
});

test('what no part holds comes first in its group', () => {
  const pages = [{ group: 'node', what: 'Hashes much', limit: 'Slow.', fix: 'can' }];
  const source = dataSource(build(tables([row('partial', ['a'], 'No x.', 'can')], { pages })).all);
  assert.ok(source.indexOf('Hashes much') < source.indexOf('No x.'));
});

test('the real files: every name of the tables is on the page once its row is limited, and no address is there twice', () => {
  const read = (file) => JSON.parse(readFileSync(new URL(`../src/components/${file}`, import.meta.url), 'utf8'));
  const real = { support: read('NodeSupport/support.json'), wasix: read('NodeSupport/wasix-support.json'), linux: read('LinuxSupport/table.json'), pages: read('Limits/pages.json'), same: read('Limits/same.json') };
  const { all } = build(real);
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
  const named = new Set(all.flatMap((e) => e.functions.flatMap(([list, names]) => list.flatMap((module) => names.map((name) => `${module.split(', ')[0]} ${name}`)))));
  for (const mod of real.support.modules) for (const r of mod.rows) if (r.limit) for (const name of r.members) assert.ok(named.has(`${mod.name} ${name}`), `${mod.name}.${name}`);
});
