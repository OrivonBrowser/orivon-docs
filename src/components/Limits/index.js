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

const plain = (words) => words.join(' ').toLowerCase().replace(/`/g, '');

// The text an entry is searched in, with the titles it stands under. A function is found as `name` and as `module.name`.
const haystack = new Map(
  GROUPS.flatMap(([, title, parts]) =>
    parts.flatMap(([part, list]) =>
      list.map(([id, functions, text, limit, , instead, example, packages = []]) => [
        id,
        plain([
          title,
          part,
          ...functions.flatMap(([modules, names]) => (modules.length ? modules.flatMap((module) => names.map((name) => `${module}.${name}`)) : names)),
          ...text,
          limit,
          instead,
          example,
          ...packages.flatMap(([names, other]) => [...names, other]),
        ]),
      ]),
    ),
  ),
);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// As a module reads in code: `app`, not `electron.app`, and `<webview>` for the tag.
const moduleName = (name) => name.replace(/^electron\./, '').replace(/^webview\b/, '<webview>');

// More names than this are folded.
const MANY = 40;
const functionCount = (functions) => functions.reduce((n, [, list]) => n + list.length, 0);

function Functions({functions, part, open}) {
  const names = functions.map(([modules, list]) => (
    <span key={modules.join()} className={styles.functions}>
      {/* The part says the module where it is the whole part. */}
      {modules.length > 0 && modules.join(', ') !== part && <span className={styles.module}>{modules.map(moduleName).join(', ')}:</span>}
      {list.map((name) => (
        <code key={name}>{name}</code>
      ))}
    </span>
  ));
  const count = functionCount(functions);
  if (count <= MANY) return names;
  return (
    <details className={styles.many} open={open || undefined}>
      <summary>{count} functions</summary>
      {names}
    </details>
  );
}

function Entry({entry: [id, functions, text, limit, fix, instead, example, packages = []], part, hidden, wanted}) {
  // While searching, a long list of packages shows those that were asked for.
  const asked = packages.filter(([names, other]) => wanted.some((word) => plain([...names, other]).includes(word)));
  const many = functionCount(functions) > MANY;
  const names = <Functions functions={functions} part={part} open={wanted.length > 0} />;
  const anchor = (
    <a className={styles.anchor} href={`#${id}`} aria-label={`Address of this limit: ${text[0] ?? functions[0][1][0]}`}>
      #
    </a>
  );
  return (
    <li id={id} className={styles.entry} hidden={hidden}>
      <div className={styles.what}>
        {!many && names}
        {text.length > 0 ? (
          <span>
            <Rich text={text.join(', ')} /> {anchor}
          </span>
        ) : (
          anchor
        )}
        {many && names}
      </div>
      <p className={styles.limit}>
        <Rich text={limit} /> <Fix fix={fix} />
      </p>
      {instead && (
        <p className={styles.instead}>
          Instead: <Rich text={instead} />
        </p>
      )}
      {example && (
        <p className={styles.instead}>
          For example: <Rich text={example} />
        </p>
      )}
      {packages.length > 0 && (
        <dl className={styles.packages}>
          <div className={styles.head}>
            <dt>Package</dt>
            <dd>Instead</dd>
          </div>
          {(asked.length > 0 ? asked : packages).map(([names, other]) => (
            <div key={names[0]}>
              <dt>
                {names.map((name) => (
                  <code key={name}>{name}</code>
                ))}
              </dt>
              <dd>
                <Rich text={other} />
              </dd>
            </div>
          ))}
        </dl>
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
                      <Entry key={entry[0]} entry={entry} part={part} hidden={!matches(entry)} wanted={wanted} />
                    ))}
                  </ul>
                );
                return part ? (
                  <details key={part} className={styles.part} hidden={found === 0} {...fold(`${key}/${part}`)}>
                    <summary>
                      <span>
                        <Rich text={part.split(', ').map(moduleName).join(', ')} />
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
