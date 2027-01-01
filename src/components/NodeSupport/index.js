import React from 'react';
import {RUNTIMES, STATUSES, namesOf, countByStatus} from './data';
import {WASIX_GROUPS, WASIX_VERSION} from './wasix-data';
import Fix from '../Limits/Fix';
import styles from './styles.module.css';

const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

// `code` between backticks, the rest as text.
export function Rich({text}) {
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

export function Badge({status}) {
  return (
    <span className={styles.badge}>
      <Icon status={status} />
      {STATUS[status].label}
    </span>
  );
}

export function Legend({statuses}) {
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

// `uses`, where a table has it, counts the programs that call a function.
export function Names({names, uses = {}}) {
  return (
    <span className={styles.names}>
      {names.map((n) => (
        <code key={n}>
          {n}
          {uses[n] && <span className={styles.uses}>{uses[n]}</span>}
        </code>
      ))}
    </span>
  );
}

// The split of one module as a thin bar. The counts beside it carry the figures.
export function Bar({counts, total}) {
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

// One column per status, so the same status lines up from row to row. A table without a status leaves it out.
export function Counts({counts, without}) {
  return (
    <span className={styles.counts}>
      {STATUSES.filter((s) => s.key !== without).map((s) =>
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

// How many functions a list of rows holds, by status.
export function countRows(rows) {
  return countByStatus(rows.flatMap((row) => (row.names ?? row.items).map(() => ({status: row.status}))));
}

/* The rows of a line that is open: {status, names or items, note, limit, fix}. `items` are sentences.
   A row with a `limit` shows it as its line, and keeps the note behind "More". */
export function Rows({rows, uses}) {
  return (
    <div className={styles.rows}>
      {rows.map((row, i) => (
        <div key={i} className={styles.row}>
          {/* The status is named once for a run of rows that share it. */}
          {i > 0 && rows[i - 1].status === row.status ? <span className={styles.same} /> : <Badge status={row.status} />}
          <div>
            {row.names && <Names names={row.names} uses={uses} />}
            {row.items && (
              <ul className={styles.items}>
                {row.items.map((item) => (
                  <li key={item}>
                    <Rich text={item} />
                  </li>
                ))}
              </ul>
            )}
            {row.limit && (
              <p className={styles.limit}>
                <Rich text={row.limit} /> <Fix fix={row.fix} />
              </p>
            )}
            {row.note && !row.limit && (
              <p className={styles.note}>
                <Rich text={row.note} />
              </p>
            )}
            {row.note && row.limit && (
              <details className={styles.more}>
                <summary>More</summary>
                <p className={styles.note}>
                  <Rich text={row.note} />
                </p>
              </details>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* One line of a list. Open it to read its functions. */
export function Topic({title, about, rows, uses, without}) {
  const counts = countRows(rows);
  return (
    <details className={styles.module}>
      <summary>
        <span className={styles.moduleName}>
          {title}
          {about && (
            <span className={styles.about}>
              <Rich text={about} />
            </span>
          )}
        </span>
        <Bar counts={counts} total={Object.values(counts).reduce((a, b) => a + b)} />
        <Counts counts={counts} without={without} />
      </summary>
      <Rows rows={rows} uses={uses} />
    </details>
  );
}

/* One line per module. */
function RuntimeModules({runtime}) {
  return (
    <>
      <p className={styles.runtime}>
        {runtime.label} <span className={styles.runtimeVersion}>{runtime.version}</span>
      </p>
      <div className={styles.modules}>
        {runtime.modules.map((mod) => (
          <Topic
            key={mod.name}
            title={runtime.topics ? mod.name : <code>{mod.name}</code>}
            about={mod.about}
            rows={mod.rows.map((row) => ({status: row[0], names: namesOf(row), note: row[2], limit: row[3], fix: row[4]}))}
            without={runtime.without}
          />
        ))}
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

/* The same table for WASIX, whose lines are topics. The page around it shows the legend. */
export function WasixSupport() {
  return (
    <div className={styles.root}>
      <RuntimeModules runtime={{label: 'WASIX', version: WASIX_VERSION, modules: WASIX_GROUPS, missing: [], topics: true, without: 'security'}} />
    </div>
  );
}
