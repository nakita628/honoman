import type { UserConfig } from 'vite-plus'

type Override = NonNullable<NonNullable<UserConfig['lint']>['overrides']>[number]

// What a package adds to its `lint.overrides` to keep the code that only computes apart from
// the code that acts. A file under one of these overrides cannot reach anything that reads or
// changes the world: it is what it is given, and what it returns.
//
// `effects` are the import patterns of the package's own modules that act (`**/effects/**`).

const message =
  'This file is pure: it computes from what it is given. What acts on the world lives with the effects.'

// The world, as a script can reach it without an import.
const globals = [
  'document',
  'window',
  'globalThis',
  'self',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'requestAnimationFrame',
  'requestIdleCallback',
  'queueMicrotask',
  'console',
  'process',
  'alert',
  'confirm',
  'prompt',
].map((name) => ({ name, message }))

// A value that is not the same on every call.
const properties = [
  { object: 'Date', property: 'now', message },
  { object: 'Math', property: 'random', message },
  { object: 'crypto', property: 'randomUUID', message },
  { object: 'crypto', property: 'getRandomValues', message },
  { object: 'performance', property: 'now', message },
]

// The hooks of React that keep something between two draws or act after one. `useCallback`,
// `useMemo` and `memo` are left: they change when a value is made, not what it is.
const reactEffects = [
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
  'useState',
  'useReducer',
  'useRef',
  'useImperativeHandle',
  'useSyncExternalStore',
  'useContext',
  'useTransition',
  'useDeferredValue',
  'useOptimistic',
  'useActionState',
  'use',
]

/** Pure functions: no editor, no Node, no React, no store, none of the `effects`. */
export function pureLint(files: readonly string[], effects: readonly string[]): Override {
  return {
    files: [...files],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'vscode',
                'node:*',
                'react',
                'react/*',
                'react-dom',
                'react-dom/*',
                'zustand',
                'zustand/*',
                ...effects,
              ],
              message,
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...globals],
      'no-restricted-properties': ['error', ...properties],
    },
  }
}

/**
 * Pure components: what is drawn is the props and nothing else, and what happens is reported
 * through a prop, not done. No store, no effect, no state of their own.
 */
export function pureComponentLint(files: readonly string[], effects: readonly string[]): Override {
  return {
    files: [...files],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'react', importNames: reactEffects, message }],
          patterns: [
            {
              group: [
                'vscode',
                'node:*',
                'react-dom',
                'react-dom/*',
                'zustand',
                'zustand/*',
                ...effects,
              ],
              message,
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...globals],
      'no-restricted-properties': ['error', ...properties],
    },
  }
}
