// The "Limitations" page: every limit of data.js, folded by what the developer is doing. All of it
// is in the page's HTML; searching and filtering only hide what does not match.
import React, {useEffect, useState} from 'react';
import {Rich} from '@site/src/components/NodeSupport';
import {GROUPS} from './data';
import {FIXES} from './labels';
import Fix from './Fix';
import styles from './styles.module.css';

const ALL = GROUPS.flatMap(([, , parts]) => parts.flatMap(([, list]) => list));
const COUNT = Object.fromEntries(FIXES.map((f) => [f.key, ALL.filter((e) => e[4] === f.key).length]));

// The text an entry is searched in, with the titles it stands under.
const haystack = new Map(
  GROUPS.flatMap(([, title, parts]) =>
    parts.flatMap(([part, list]) =>
      list.map(([id, code, text, limit, , instead]) => [id, [title, part, ...code, ...text, limit, instead].join(' ').toLowerCase().replace(/`/g, '')]),
    ),
  ),
);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Entry({entry: [id, code, text, limit, fix, instead], hidden}) {
  return (
    <li id={id} className={styles.entry} hidden={hidden}>
      <div className={styles.what}>
        {code.map((name) => (
          <code key={name}>{name}</code>
        ))}
        {text.length > 0 && (
          <span>
            <Rich text={text.join(', ')} />
          </span>
        )}
        <a className={styles.anchor} href={`#${id}`} aria-label={`Address of this limit: ${code[0] ?? text[0]}`}>
          #
        </a>
      </div>
      <p className={styles.limit}>
        <Rich text={limit} /> <Fix fix={fix} />
      </p>
      {instead && (
        <p className={styles.instead}>
          Instead: <Rich text={instead} />
        </p>
      )}
    </li>
  );
}

export default function Limits() {
  const [query, setQuery] = useState('');
  const [fix, setFix] = useState('');
  // Which folds the reader opened, by key. While searching, every fold with a match is open.
  const [open, setOpen] = useState({});
  const wanted = query.trim().toLowerCase().replace(/`/g, '').split(/\s+/).filter(Boolean);
  const filtering = wanted.length > 0 || fix !== '';
  const matches = (entry) => (fix === '' || entry[4] === fix) && wanted.every((word) => haystack.get(entry[0]).includes(word));

  // An address that names an entry opens the folds around it.
  useEffect(() => {
    const show = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      for (const [key, , parts] of GROUPS) {
        for (const [part, list] of parts) {
          if (!list.some((e) => e[0] === id)) continue;
          setQuery('');
          setFix('');
          setOpen((was) => ({...was, [key]: true, [`${key}/${part}`]: true}));
          // After the folds are drawn open.
          setTimeout(() => document.getElementById(id)?.scrollIntoView({block: 'center'}), 50);
        }
      }
    };
    show();
    window.addEventListener('hashchange', show);
    return () => window.removeEventListener('hashchange', show);
  }, []);

  const fold = (key) => ({
    open: filtering || Boolean(open[key]),
    onToggle: (event) => {
      // React reads `toggle` from folds inside this one too.
      if (filtering || event.target !== event.currentTarget) return;
      const now = event.currentTarget.open;
      setOpen((was) => (Boolean(was[key]) === now ? was : {...was, [key]: now}));
    },
  });

  const shown = ALL.filter(matches).length;

  return (
    <div className={styles.root}>
      <p>
        <strong>{plural(ALL.length, 'limit')}</strong> in all.
      </p>
      <input
        className={styles.search}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search: a function, a package, a word"
        aria-label="Search the limits"
      />
      <div className={styles.filters} role="group" aria-label="Show limits by label">
        {[{key: '', label: 'All'}, ...FIXES].map((f) => (
          <button key={f.key} type="button" className={styles.filter} aria-pressed={fix === f.key} onClick={() => setFix(f.key)}>
            {f.label} <span>{f.key ? COUNT[f.key] : ALL.length}</span>
          </button>
        ))}
      </div>
      <p className={styles.found} role="status">
        {filtering ? (shown ? `${plural(shown, 'limit')} shown.` : 'Nothing matches.') : ''}
      </p>
      <div className={styles.groups}>
        {GROUPS.map(([key, title, parts]) => {
          const here = parts.reduce((n, [, list]) => n + list.filter(matches).length, 0);
          return (
            <details key={key} className={styles.group} hidden={here === 0} {...fold(key)}>
              <summary>
                <span>{title}</span>
                <span className={styles.count}>{here}</span>
              </summary>
              {parts.map(([part, list]) => {
                const found = list.filter(matches).length;
                const body = (
                  <ul className={styles.entries}>
                    {list.map((entry) => (
                      <Entry key={entry[0]} entry={entry} hidden={!matches(entry)} />
                    ))}
                  </ul>
                );
                return part ? (
                  <details key={part} className={styles.part} hidden={found === 0} {...fold(`${key}/${part}`)}>
                    <summary>
                      <span>
                        <Rich text={part} />
                      </span>
                      <span className={styles.count}>{found}</span>
                    </summary>
                    {body}
                  </details>
                ) : (
                  <React.Fragment key={part}>{body}</React.Fragment>
                );
              })}
            </details>
          );
        })}
      </div>
    </div>
  );
}
