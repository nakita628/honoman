import type { UserConfig } from 'vite-plus'

import { lint } from './rules.ts'

type Lint = NonNullable<UserConfig['lint']>

// What a package that draws with React adds to the rules of ./rules.ts, which know nothing of
// JSX: `reactPlugins` to its `plugins`, `reactLint(files)` to its `overrides`.
//
// As strict as ./rules.ts, and for the same reason. With the plugins on, their correctness /
// suspicious / perf rules are errors through `categories`: the dependencies of a hook,
// accessibility, and the react-perf rules that keep a prop from being a new value on every
// draw. `rules` below adds the ones no category enables.
export const reactPlugins: NonNullable<Lint['plugins']> = [
  ...(lint.plugins ?? []),
  'react',
  'react-perf',
  'jsx-a11y',
]

/** The override for the files React draws, which run in a browser. */
export function reactLint(files: readonly string[]): NonNullable<Lint['overrides']>[number] {
  return {
    files: [...files],
    env: { browser: true },
    rules: {
      // The one rule turned off: it asks for `React` in scope, which the `react-jsx` runtime of
      // tsconfig.json makes unnecessary, and oxlint does not read that setting.
      'react/react-in-jsx-scope': 'off',
      'react/rules-of-hooks': 'error',
      // An effect with no list of dependencies runs again after every draw.
      'custom/effect-deps': 'error',
      'react/checked-requires-onchange-or-readonly': 'error',
      'react/display-name': 'error',
      'react/jsx-no-target-blank': 'error',
      'react/jsx-no-useless-fragment': 'error',
      'react/no-unescaped-entities': 'error',
      'react/function-component-definition': 'error',
      'react/hook-use-state': 'error',
      'react/jsx-boolean-value': 'error',
      'react/jsx-curly-brace-presence': 'error',
      'react/jsx-fragments': 'error',
      'react/jsx-handler-names': 'error',
      'react/jsx-pascal-case': 'error',
      'react/jsx-props-no-spreading': 'error',
      'react/self-closing-comp': 'error',
      'react/button-has-type': 'error',
      'react/jsx-filename-extension': ['error', { extensions: ['.tsx'] }],
      'react/no-clone-element': 'error',
      'react/no-danger': 'error',
      'react/no-react-children': 'error',
      'react/no-unknown-property': 'error',
      'react/only-export-components': 'error',
      'react/prefer-function-component': 'error',
      'react/no-multi-comp': 'error',
      'jsx-a11y/anchor-ambiguous-text': 'error',
    },
  }
}
