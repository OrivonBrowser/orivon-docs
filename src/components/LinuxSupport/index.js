// Everything a Linux program can ask for, and what it gets when it runs as WASIX in a Web3site.
//
// table.json holds the parts of the page. A part is a list of topics, a topic a list of rows:
// {level, members: names of functions or options, or items: sentences, note}. `uses` counts, for a
// missing function, the programs of a Linux laptop that call it. The WASIX functions themselves are
// in NodeSupport/wasix-data.js.
import React from 'react';
import Link from '@docusaurus/Link';
import {Bar, Counts, Legend, Rich, Rows, Topic, countRows} from '@site/src/components/NodeSupport';
import {WASIX_GROUPS} from '@site/src/components/NodeSupport/wasix-data';
import shared from '@site/src/components/NodeSupport/styles.module.css';
import table from './table.json';
import styles from './styles.module.css';

const rowsOf = (topic) => topic.rows.map(({level, members, items, note, limit, fix}) => ({status: level, names: members, items, note, limit, fix}));

const STATUSES = [
  {key: 'full', means: 'There, and none of our tests found a difference.'},
  {key: 'partial', means: 'Works, and you lose something: the line says what.'},
  {key: 'different', means: 'Does the whole job another way than Linux. You lose nothing.'},
  {key: 'none', means: 'Not there, or there and always fails. The note says why.'},
];

const wasixRows = WASIX_GROUPS.flatMap((group) => group.rows.map(([status, names]) => ({status, names: names.split(', ')})));

// The parts of the page that are counted, in its order. `id` is the anchor of the part's heading.
const PARTS = [
  {id: 'system-functions', title: 'System functions', about: 'What the program calls', topics: table.functions},
  {id: 'options-and-flags', title: 'Options and flags', about: 'What it passes to them', topics: table.options},
  {id: 'behaviour', title: 'Behaviour', about: 'What it counts on', topics: table.behaviour},
  {id: 'files-every-linux-has', title: 'Files every Linux has', about: 'What it opens', topics: table.paths},
  {id: 'header-files', title: 'Header files', about: 'What it includes', topics: table.headers},
  {id: 'wasix-functions', title: 'WASIX functions', about: 'What every language calls underneath', rows: wasixRows},
  {id: 'options-of-spawn', title: 'Options of spawn', about: 'How the site starts it', topics: table.spawn},
];

export function LinuxLegend() {
  return (
    <div className={shared.root}>
      <Legend statuses={STATUSES} />
    </div>
  );
}

/* One line per part of the page, with its counts. Each leads to the part. */
export function LinuxOverview() {
  return (
    <div className={shared.root}>
      <div className={shared.modules}>
        {PARTS.map(({id, title, about, topics, rows}) => {
          const counts = countRows(rows ?? topics.flatMap(rowsOf));
          const total = Object.values(counts).reduce((a, b) => a + b);
          return (
            <Link key={id} to={`#${id}`} className={styles.part}>
              <span className={shared.moduleName}>
                {title}
                <span className={shared.about}>{about}</span>
              </span>
              <Bar counts={counts} total={total} />
              <Counts counts={counts} without="security" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/* The limits no function shows. Always open: they decide whether a program can run at all. */
export function LinuxLimits() {
  return (
    <div className={shared.root}>
      <div className={shared.modules}>
        {table.limits.map((topic) => (
          <section key={topic.name} className={styles.limit}>
            <p className={styles.limitName}>
              {topic.name}
              <span className={shared.about}>{topic.about}</span>
            </p>
            <Rows rows={rowsOf(topic)} />
          </section>
        ))}
      </div>
    </div>
  );
}

/* Why a function is missing, with how many are missing for that reason. */
export function LinuxReasons() {
  return (
    <table className={styles.reasons}>
      <thead>
        <tr>
          <th>Reason</th>
          <th>Functions</th>
          <th>Why</th>
        </tr>
      </thead>
      <tbody>
        {table.reasons.map((reason) => (
          <tr key={reason.name}>
            <td>{reason.name}</td>
            <td>{reason.members}</td>
            <td>
              <Rich text={reason.means} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* One part of the table, a line per topic. */
export default function LinuxSupport({part}) {
  return (
    <div className={shared.root}>
      <div className={shared.modules}>
        {table[part].map((topic) => (
          <Topic key={topic.name} title={<Rich text={topic.name} />} about={topic.about} rows={rowsOf(topic)} uses={table.uses} without="security" />
        ))}
      </div>
    </div>
  );
}
