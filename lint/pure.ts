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

/**
 * Pure code: no editor, no Node, no store, none of the `effects`, nothing of the page.
 *
 * With `components`, the files are React components, which may draw (`react`, `memo`,
 * `useCallback`) but keep nothing between two draws and do nothing after one: what is drawn
 * is the props, and what happens is reported through a prop. Without, React is out
 * altogether.
 */
export function pureLint(
  files: readonly string[],
  effects: readonly string[],
  { components = false }: { readonly components?: boolean } = {},
): Override {
  const react = components
    ? { paths: [{ name: 'react', importNames: reactEffects, message }] }
    : { patterns: ['react', 'react/*'] }
  return {
    files: [...files],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: react.paths ?? [],
          patterns: [
            {
              group: [
                'vscode',
                'node:*',
                'react-dom',
                'react-dom/*',
                'zustand',
                'zustand/*',
                ...(react.patterns ?? []),
                ...effects,
              ],
              message,
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...globals],
      'no-restricted-properties': ['error', ...properties],
      // `new Date()`, which the list above cannot name.
      'custom/no-current-time': 'error',
      // A pure function does not write to what it is given, and its types say so. Not for a
      // component: the events and the nodes of React are not declared readonly.
      ...(components ? {} : { 'typescript/prefer-readonly-parameter-types': 'error' }),
    },
  }
}
