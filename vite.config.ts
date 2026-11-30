import { defineConfig } from 'vite-plus'

export default defineConfig({
  // Single source of truth for formatting style. Vite+ merges this root config into every
  // workspace config, so the packages inherit these options and only declare what is specific
  // to them.
  //
  // `fmt.ignorePatterns` is inherited too, so only patterns that mean the same from any
  // workspace (`**/…`) belong here.
  fmt: {
    // release-please writes the changelog in its own Markdown style and rewrites it on every
    // release.
    ignorePatterns: ['**/CHANGELOG.md'],
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    experimentalSortImports: {},
  },
})
