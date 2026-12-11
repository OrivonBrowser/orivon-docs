import React, {useMemo, useState} from 'react';
import {useStorageSlot} from '@docusaurus/theme-common';
import {
  RUNTIMES,
  ALL_MODULES,
  ALL_MISSING,
  FUNCTIONS,
  STATUSES,
  namesOf,
  countByStatus,
} from './data';
import styles from './styles.module.css';

const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s]));
const MISSING_NOTE = 'No part of this module exists: importing it fails the build.';
const VERSIONS = RUNTIMES.map((r) => `${r.label} ${r.version}`).join(' or ');

// `code` between backticks, the rest as text.
function Rich({text}) {
  if (!text) return null;
  return text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));
}

// A shape per status, so that no status is told by colour alone.
function Icon({status}) {
  const shape = {
    full: (
      <>
        <circle cx="8" cy="8" r="7" fill="var(--st)" />
        <path d="M4.6 8.3l2.3 2.3 4.6-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    partial: (
      <>
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="var(--st)" strokeWidth="1.5" />
        <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5z" fill="var(--st)" />
      </>
    ),
    different: (
      <>
        <circle cx="8" cy="8" r="7" fill="var(--st)" />
        <path d="M4.5 6.4h7M4.5 9.6h7M9.9 4.2L6.1 11.8" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
    security: (
      <>
        <path d="M8 1l6 2.2v4.3c0 3.6-2.5 6.3-6 7.5-3.5-1.2-6-3.9-6-7.5V3.2z" fill="var(--st)" />
        <path d="M8 4.6v4.2M8 11.1v.2" fill="none" stroke="#0b0b0b" strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
    none: (
      <>
        <circle cx="8" cy="8" r="7" fill="var(--st)" />
        <path d="M5.3 5.3l5.4 5.4M10.7 5.3l-5.4 5.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  }[status];
  return (
    <svg className={`${styles.icon} ${styles[status]}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {shape}
    </svg>
  );
}

function Badge({status}) {
  return (
    <span className={styles.badge}>
      <Icon status={status} />
      {STATUS[status].label}
    </span>
  );
}

function Legend() {
  return (
    <ul className={styles.legend}>
      {STATUSES.map((s) => (
        <li key={s.key}>
          <Badge status={s.key} />
          <span className={styles.means}>{s.means}</span>
        </li>
      ))}
    </ul>
  );
}

function Names({names}) {
  return (
    <span className={styles.names}>
      {names.map((n) => (
        <code key={n}>{n}</code>
      ))}
    </span>
  );
}

// The split of one module as a thin bar. The counts beside it carry the figures.
function Bar({counts, total}) {
  return (
    <span className={styles.bar} aria-hidden="true">
      {STATUSES.filter((s) => counts[s.key] > 0).map((s) => (
        <span
          key={s.key}
          className={`${styles.segment} ${styles[s.key]}`}
          style={{flexGrow: counts[s.key]}}
          title={`${s.label}: ${counts[s.key]} of ${total}`}
        />
      ))}
    </span>
  );
}

// One column per status, so the same status lines up from row to row.
function Counts({counts}) {
  return (
    <span className={styles.counts}>
      {STATUSES.map((s) =>
        counts[s.key] > 0 ? (
          <span key={s.key} className={styles.count} title={s.label}>
            <Icon status={s.key} />
            <span className={styles.srOnly}>{s.label}: </span>
            {counts[s.key]}
          </span>
        ) : (
          <span key={s.key} />
        ),
      )}
    </span>
  );
}

/* ---------- A: one line per module, open one to read its functions ---------- */
function ByModule() {
  return (
    <>
      <Legend />
      {RUNTIMES.map((runtime) => (
        <RuntimeModules key={runtime.key} runtime={runtime} />
      ))}
    </>
  );
}

function RuntimeModules({runtime}) {
  return (
    <>
      <p className={styles.runtime}>
        {runtime.label} <span className={styles.runtimeVersion}>{runtime.version}</span>
      </p>
      <div className={styles.modules}>
        {runtime.modules.map((mod) => {
          const records = FUNCTIONS.filter((f) => f.module === mod.name);
          const counts = countByStatus(records);
          return (
            <details key={mod.name} className={styles.module}>
              <summary>
                <span className={styles.moduleName}>
                  <code>{mod.name}</code>
                  {mod.about && (
                    <span className={styles.about}>
                      <Rich text={mod.about} />
                    </span>
                  )}
                </span>
                <Bar counts={counts} total={records.length} />
                <Counts counts={counts} />
              </summary>
              <div className={styles.rows}>
                {mod.rows.map((row, i) => (
                  <div key={i} className={styles.row}>
                    {/* The status is named once for a run of rows that share it. */}
                    {i > 0 && mod.rows[i - 1][0] === row[0] ? <span className={styles.same} /> : <Badge status={row[0]} />}
                    <div>
                      <Names names={namesOf(row)} />
                      {row[2] && (
                        <p className={styles.note}>
                          <Rich text={row[2]} />
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
        {runtime.missing.length > 0 && (
          <details className={styles.module}>
            <summary>
              <span className={styles.moduleName}>
                <code>{runtime.missing.length} modules</code>
                <span className={styles.about}>Missing whole</span>
              </span>
              <Bar counts={{none: 1}} total={1} />
              <Counts counts={{none: runtime.missing.length}} />
            </summary>
            <div className={styles.rows}>
              <div className={styles.row}>
                <Badge status="none" />
                <div>
                  <Names names={runtime.missing} />
                  <p className={styles.note}>No part of these modules exists: importing one fails the build.</p>
                </div>
              </div>
            </div>
          </details>
        )}
      </div>
    </>
  );
}

/* ---------- B: type a name, read its line ---------- */
const SEARCHABLE = [
  ...FUNCTIONS,
  ...ALL_MISSING.map((name) => ({module: name, fn: '', status: 'none', note: MISSING_NOTE})),
];
const PAGE = 60;

function Search() {
  const [query, setQuery] = useState('');
  const [off, setOff] = useState([]);
  const [all, setAll] = useState(false);
  const totals = useMemo(() => countByStatus(SEARCHABLE), []);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^node:/, '');
    return SEARCHABLE.filter((f) => {
      if (off.includes(f.status)) return false;
      if (!q) return true;
      const full = `${f.module}.${f.fn}`.toLowerCase();
      return full.includes(q);
    });
  }, [query, off]);

  const shown = all || query ? found : found.slice(0, PAGE);
  const toggle = (key) => setOff((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));

  return (
    <>
      <input
        className={styles.search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Type a function or a module: readFileSync, child_process, showOpenDialog…"
        aria-label="Search Node and Electron functions"
      />
      <div className={styles.chips} role="group" aria-label="Show these levels">
        {STATUSES.map((s) => (
          <button
            key={s.key}
            type="button"
            className={styles.chip}
            aria-pressed={!off.includes(s.key)}
            onClick={() => toggle(s.key)}
            title={s.means}
          >
            <Icon status={s.key} />
            {s.label}
            <span className={styles.chipCount}>{totals[s.key]}</span>
          </button>
        ))}
      </div>
      <table className={`${styles.results} ${styles.lookup}`}>
        <thead>
          <tr>
            <th>Function</th>
            <th>Support</th>
            <th>What to know</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((f) => (
            <tr key={`${f.module}.${f.fn}`}>
              <td>
                <code>
                  <span className={styles.dim}>{f.module}</span>
                  {f.fn && `.${f.fn}`}
                </code>
              </td>
              <td>
                <Badge status={f.status} />
              </td>
              <td className={styles.noteCell}>
                <Rich text={f.note} />
              </td>
            </tr>
          ))}
          {shown.length === 0 && (
            <tr>
              <td colSpan={3} className={styles.empty}>
                Nothing by that name in {VERSIONS}.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {shown.length < found.length && (
        <button type="button" className={styles.more} onClick={() => setAll(true)}>
          Show all {found.length}
        </button>
      )}
    </>
  );
}

/* ---------- C: five lists, one per level ---------- */
function ByStatus() {
  return (
    <>
      {STATUSES.map((s) => {
        const groups = ALL_MODULES.map((mod) => ({mod, rows: mod.rows.filter((row) => row[0] === s.key)})).filter(
          (g) => g.rows.length > 0,
        );
        const total = FUNCTIONS.filter((f) => f.status === s.key).length;
        return (
          <section key={s.key} className={styles.level}>
            <h3 className={styles.levelTitle}>
              <Icon status={s.key} />
              {s.label}
              <span className={styles.levelCount}>{total} functions</span>
            </h3>
            <p className={styles.levelMeans}>{s.means}</p>
            <table className={styles.results}>
              <tbody>
                {groups.flatMap(({mod, rows}) =>
                  rows.map((row, i) => (
                    <tr key={`${mod.name}-${i}`}>
                      <td className={styles.modCell}>{i === 0 && <code>{mod.name}</code>}</td>
                      <td>
                        <Names names={namesOf(row)} />
                        {row[2] && (
                          <p className={styles.note}>
                            <Rich text={row[2]} />
                          </p>
                        )}
                      </td>
                    </tr>
                  )),
                )}
                {s.key === 'none' && ALL_MISSING.length > 0 && (
                  <tr>
                    <td className={styles.modCell}>Whole modules</td>
                    <td>
                      <Names names={ALL_MISSING} />
                      <p className={styles.note}>No part of these modules exists: importing one fails the build.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        );
      })}
    </>
  );
}

const LAYOUTS = [
  {key: 'a', label: 'A · By module', hint: 'One line per module. Open one to read its functions.', view: ByModule},
  {key: 'b', label: 'B · Search', hint: 'Type a name, read its line.', view: Search},
  {key: 'c', label: 'C · By level', hint: 'Five plain lists, to read or search with Ctrl+F.', view: ByStatus},
];

// `layout` fixes one layout. Without it the page shows the draft switch between the three.
export default function NodeSupport({layout}) {
  const [stored, slot] = useStorageSlot('orivon.docs.node-support-layout');
  const active = LAYOUTS.find((l) => l.key === (layout ?? stored)) ?? LAYOUTS[0];
  const View = active.view;
  return (
    <div className={styles.root}>
      {!layout && (
        <div className={styles.draft}>
          <p>
            <strong>Draft.</strong> Three layouts of the same table. Pick the one to keep; the other two go.
          </p>
          <div className={styles.tabs} role="tablist" aria-label="Layout">
            {LAYOUTS.map((l) => (
              <button
                key={l.key}
                type="button"
                role="tab"
                aria-selected={l.key === active.key}
                className={styles.tab}
                onClick={() => slot.set(l.key)}
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className={styles.hint}>{active.hint}</p>
        </div>
      )}
      <View />
    </div>
  );
}
