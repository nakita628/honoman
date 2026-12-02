import type { UserConfig } from 'vite-plus'

type Override = NonNullable<NonNullable<UserConfig['lint']>['overrides']>[number]

// What a package adds to its `lint.overrides` to keep the parts that run in different places
// apart: a script of a browser does not reach for Node, the half that runs on Node does not
// reach for the page.
//
// An override that comes later replaces the rule of an earlier one for the files they share,
// it does not add to it: the list of a narrower set of files restates what it keeps.

/** Imports a set of files may not make, and why. */
export type Wall = {
  /** The import patterns, as `.gitignore` writes them. */
  readonly group: readonly string[]
  /** Only these names of the modules, when not everything of them is out of reach. */
  readonly importNames?: readonly string[]
  readonly message: string
}

/** Keeps `files` from importing what is behind `walls`, and from the `globals` given. */
export function boundaryLint(
  files: readonly string[],
  walls: readonly Wall[],
  globals: readonly { readonly name: string; readonly message: string }[] = [],
): Override {
  return {
    files: [...files],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: walls.map(({ group, importNames, message }) => ({
            group: [...group],
            ...(importNames ? { importNames: [...importNames] } : {}),
            message,
          })),
        },
      ],
      ...(globals.length > 0 ? { 'no-restricted-globals': ['error', ...globals] } : {}),
    },
  }
}
