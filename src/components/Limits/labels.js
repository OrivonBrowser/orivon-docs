// What `fix` on a limited row says, as the pages show it.
export const FIXES = [
  {key: 'can', label: 'Can be fixed', means: 'Not built yet. Nothing stands in the way.'},
  {key: 'core', label: 'Needs a change in Orivon', means: "The site's tools cannot do it alone, the browser could offer it."},
  {key: 'unknown', label: 'Not looked into yet', means: 'Nobody has checked yet whether it can be built.'},
  {key: 'browser', label: 'No way today', means: 'Neither the web engine nor Electron offers one.'},
  {key: 'rule', label: 'Blocked on purpose', means: 'Orivon refuses it to protect the person. The line says what.'},
];

export const FIX_LABEL = Object.fromEntries(FIXES.map((f) => [f.key, f.label]));
