// Run with: node --test scripts/limits.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LimitsError, build, dataSource, pageRecords } from './limits.mjs';

const none = { limits: [], functions: [], options: [], behaviour: [], paths: [], headers: [], spawn: [] };
const tables = (rows, more = {}) => ({
  support: { missing: { node: [], electron: [] }, modules: [{ runtime: 'node', name: 'fs', rows }] },
  wasix: { groups: [] },
  linux: none,
  pages: [],
  ...more,
});
const row = (level, members, limit, fix) => ({ level, members, ...(limit && { limit }), ...(fix && { fix }) });

test('a limited row is listed, and rows with one limit are one entry', () => {
  const { all } = build(tables([row('partial', ['a'], 'No x.', 'can'), row('unsupported', ['b'], 'No x.', 'can'), row('full', ['c'])]));
  assert.deepEqual(all.map((e) => [e.group, e.code]), [['node', ['a', 'b']]]);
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
  assert.deepEqual(all.map((e) => e.code), [['b']]);
});

test('record files: on a support page, stale, unmeasured, packages, twice the same', () => {
  const records = pageRecords([
    { name: 'docs', json: [{ area: 'Network', what: 'Multicast', limit: 'This is stale.', fix: 'can' }, { area: 'Network', what: 'Ports', limit: 'No low ports.', fix: 'rule' }] },
    {
      name: 'unlisted',
      json: [
        { id: 'a', area: 'page', does: 'Runs a blob: script', sees: 'Refused', on_page: null, measured: 'not measured: needs a device' },
        { id: 'b', area: 'page', does: 'Already listed', sees: 'Refused too', on_page: 'P1 x' },
        { id: 'c', area: 'network', does: 'Ports again', sees: 'No low ports', measured: 'refused' },
      ],
    },
    { name: 'ecosystem', json: [{ name: 'bare-x', limit: 'Not linked', fix: 'core' }, { name: 'bare-y' }] },
  ]);
  assert.deepEqual(records.map((r) => [r.group, r.what, r.limit, r.fix]), [
    ['network', 'Ports', 'No low ports.', 'rule'],
    ['page', 'Runs a blob: script', 'Refused. Not measured.', 'unknown'],
    ['bare', '`bare-x`', 'Not linked.', 'core'],
  ]);
});

test('the same tables give the same bytes, and an entry keeps its address', () => {
  const one = build(tables([row('partial', ['a'], 'No x.', 'can')])).all;
  const two = build(tables([row('partial', ['z'], 'No z.', 'can'), row('partial', ['a'], 'No x.', 'can')])).all;
  assert.equal(dataSource(one), dataSource(build(tables([row('partial', ['a'], 'No x.', 'can')])).all));
  assert.equal(two[1].id, one[0].id);
});
