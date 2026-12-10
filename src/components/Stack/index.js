import React from 'react';
import {useStorageSlot} from '@docusaurus/theme-common';
import styles from './styles.module.css';

// The framework and language a reader picked. Every example on every page follows the choice,
// and it is kept for their next visit.
//
//   <StackPicker />                              the buttons
//   <Variant framework="react" file="src/App.tsx">   one example, shown when it matches
//   <Framework />                                the picked framework's name, inline
//   <AppFile />                                  the picked framework's main component file

export const FRAMEWORKS = [
  {key: 'react', label: 'React', file: 'src/App.tsx'},
  {key: 'next', label: 'Next.js', file: 'app/page.tsx'},
  {key: 'vue', label: 'Vue', file: 'src/App.vue'},
  {key: 'svelte', label: 'Svelte', file: 'src/App.svelte'},
];

export const LANGUAGES = [
  {key: 'ts', label: 'TypeScript'},
  {key: 'js', label: 'JavaScript'},
];

function useStack() {
  const [storedFramework, frameworkSlot] = useStorageSlot('orivon.docs.framework');
  const [storedLanguage, languageSlot] = useStorageSlot('orivon.docs.language');
  const framework = FRAMEWORKS.find((f) => f.key === storedFramework) ?? FRAMEWORKS[0];
  const language = LANGUAGES.find((l) => l.key === storedLanguage) ?? LANGUAGES[0];
  return {framework, language, frameworkSlot, languageSlot};
}

// A TypeScript file name as the JavaScript project has it.
function inLanguage(file, language) {
  return language === 'js' ? file.replace(/\.ts(x?)$/, '.js$1') : file;
}

const lists = (value) => (value ? value.split(',').map((v) => v.trim()) : null);

function Group({label, options, active, onPick}) {
  return (
    <div className={styles.group} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={styles.button}
          aria-pressed={option.key === active}
          onClick={() => onPick(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function StackPicker() {
  const {framework, language, frameworkSlot, languageSlot} = useStack();
  return (
    <div className={styles.picker}>
      <Group label="Framework" options={FRAMEWORKS} active={framework.key} onPick={(k) => frameworkSlot.set(k)} />
      <Group label="Language" options={LANGUAGES} active={language.key} onPick={(k) => languageSlot.set(k)} />
    </div>
  );
}

// Shown only for the frameworks and languages it names; leaving one out means "any".
// `file` is written as the TypeScript name and shown as the picked language has it.
export function Variant({framework, lang, file, children}) {
  const stack = useStack();
  const frameworks = lists(framework);
  const languages = lists(lang);
  if (frameworks && !frameworks.includes(stack.framework.key)) return null;
  if (languages && !languages.includes(stack.language.key)) return null;
  if (!file) return children;
  return (
    <div className={styles.variant}>
      <div className={styles.file}>{inLanguage(file, stack.language.key)}</div>
      {children}
    </div>
  );
}

export function Framework() {
  return useStack().framework.label;
}

export function AppFile() {
  const {framework, language} = useStack();
  return <code>{inLanguage(framework.file, language.key)}</code>;
}
