// Looks up names in the tables of the page: one that is typed, or all that `nm` prints for a program.
import React, {useMemo, useState} from 'react';
import {Rows} from '@site/src/components/NodeSupport';
import {WASIX_GROUPS} from '@site/src/components/NodeSupport/wasix-data';
import shared from '@site/src/components/NodeSupport/styles.module.css';
import table from './table.json';
import styles from './styles.module.css';

const LABELS = {full: 'full', partial: 'partial', different: 'different', none: 'unsupported'};

const INDEX = new Map();
for (const part of ['functions', 'options', 'paths', 'headers']) {
  for (const {rows} of table[part]) {
    for (const {level, members = [], note} of rows) {
      for (const name of members) if (!INDEX.has(name)) INDEX.set(name, {status: level, note});
    }
  }
}
for (const {rows} of WASIX_GROUPS) {
  for (const [status, names, note] of rows) {
    for (const name of names.split(', ')) if (!INDEX.has(name)) INDEX.set(name, {status, note});
  }
}

// The names glibc gives a program for functions of the table: open64, __printf_chk, __isoc99_sscanf.
const GLIBC = {__xstat: 'stat', __fxstat: 'fstat', __lxstat: 'lstat', __fxstatat: 'fstatat', __open_2: 'open', __fdelt_chk: 'select'};

function resolve(token) {
  const plain = token.replace(/64$/, '').replace(/64_2$/, '_2');
  const bare = plain.replace(/^__isoc(99|23)_/, '').replace(/^_+/, '').replace(/_chk$/, '').replace(/64$/, '');
  return [token, GLIBC[plain], plain, bare].find((name) => INDEX.has(name));
}

// Every word of the text, without what `nm` prints around a name: addresses, one-letter types, versions.
function tokensOf(text) {
  const words = text.split(/[\s,;"<>]+/).map((word) => word.replace(/@.*$/, '').replace(/\(\)?$/, ''));
  return [...new Set(words.filter((word) => word.length > 1 && !/^([0-9a-f]{8,}|#include|\(\d+\)?|\d+\)?)$/.test(word)))];
}

function look(text) {
  const counts = {full: 0, partial: 0, different: 0, none: 0};
  const rows = new Map();
  const unknown = [];
  const seen = new Set();
  for (const token of tokensOf(text)) {
    const name = resolve(token);
    // A name with an underscore first, and in no table, is the compiler's own.
    if (!name && !token.startsWith('_')) unknown.push(token);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const {status, note} = INDEX.get(name);
    counts[status]++;
    const key = `${status} ${note}`;
    if (!rows.has(key)) rows.set(key, {status, names: [], note});
    rows.get(key).names.push(name);
  }
  const order = ['none', 'different', 'partial', 'full'];
  return {counts, unknown, total: seen.size, rows: [...rows.values()].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))};
}

export default function LinuxCheck() {
  const [text, setText] = useState('');
  const found = useMemo(() => look(text), [text]);
  // A long list shows what needs attention; a few names show all.
  const rows = found.total > 12 ? found.rows.filter((row) => row.status !== 'full') : found.rows;
  return (
    <div className={shared.root}>
      <textarea
        className={styles.input}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={text.includes('\n') ? 8 : 2}
        spellCheck={false}
        autoCapitalize="off"
        aria-label="Names to look up"
        placeholder="flock, epoll_wait, TCP_KEEPIDLE, sys/inotify.h"
      />
      <div aria-live="polite">
        {found.total + found.unknown.length > 0 && (
          <p className={styles.summary}>
            {found.total} {found.total === 1 ? 'name' : 'names'} in the tables
            {Object.keys(LABELS)
              .filter((status) => found.counts[status] > 0)
              .map((status) => `, ${found.counts[status]} ${LABELS[status]}`)}
            .
          </p>
        )}
        {rows.length > 0 && (
          <div className={shared.modules}>
            <Rows rows={rows} uses={table.uses} />
          </div>
        )}
        {found.unknown.length > 0 && (
          <p className={styles.unknown}>
            <strong>Not in the tables:</strong> {found.unknown.join(', ')}. Such a name belongs to another library, to C++, or to glibc alone.
          </p>
        )}
      </div>
    </div>
  );
}
