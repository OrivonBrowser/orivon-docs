import React from 'react';
import {RUNTIMES, STATUSES, namesOf, countByStatus} from './data';
import {WASIX_GROUPS, WASIX_VERSION} from './wasix-data';
import styles from './styles.module.css';

const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

// What each status means on the WASIX page. No row of its table is `security`.
const WASIX_STATUSES = [
  {key: 'full', means: 'Works as WASIX and WASI say it does.'},
  {key: 'partial', means: 'Works, with a limit you will hit. The note says which.'},
  {key: 'different', means: 'Runs, but not the way other runtimes do it. The note says how.'},
  {key: 'none', means: 'Not there: a program that needs it does not start. Where the note names an error, the function is there and always fails with it.'},
];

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

function Legend({statuses}) {
  return (
    <ul className={styles.legend}>
      {statuses.map((s) => (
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

/* One line per module. Open one to read its functions. */
function RuntimeModules({runtime}) {
  return (
    <>
      <p className={styles.runtime}>
        {runtime.label} <span className={styles.runtimeVersion}>{runtime.version}</span>
      </p>
      <div className={styles.modules}>
        {runtime.modules.map((mod) => {
          const records = mod.rows.flatMap((row) => namesOf(row).map(() => ({status: row[0]})));
          const counts = countByStatus(records);
          return (
            <details key={mod.name} className={styles.module}>
              <summary>
                <span className={styles.moduleName}>
                  {runtime.topics ? mod.name : <code>{mod.name}</code>}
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

export default function NodeSupport() {
  return (
    <div className={styles.root}>
      <Legend statuses={STATUSES} />
      {RUNTIMES.map((runtime) => (
        <RuntimeModules key={runtime.key} runtime={runtime} />
      ))}
    </div>
  );
}

/* The same table for WASIX. Its lines are topics, not modules a program names. */
export function WasixSupport() {
  return (
    <div className={styles.root}>
      <Legend statuses={WASIX_STATUSES} />
      <RuntimeModules runtime={{label: 'WASIX', version: WASIX_VERSION, modules: WASIX_GROUPS, missing: [], topics: true}} />
    </div>
  );
}
