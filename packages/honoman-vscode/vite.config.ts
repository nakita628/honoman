import { defineConfig } from 'vite-plus'

import { pureComponentLint, pureLint } from '../../lint/pure.ts'
import { reactLint, reactPlugins } from '../../lint/react.ts'
import { lint } from '../../lint/rules.ts'

// The modules that act on the world: they run a command, talk to VS Code, or touch the page.
const EFFECTS = ['**/core/**', '**/panel/**', '**/preview/**', '**/effects/**', '**/extension.js']

// oxlint-disable-next-line import/no-default-export -- Vite resolves the config through its default export
export default defineConfig({
  pack: [
    {
      // One CommonJS file, which is what VS Code loads: the HTML of the panel is bundled in,
      // and `vscode` is what the extension host provides.
      entry: { extension: './src/extension.ts' },
      format: 'cjs',
      platform: 'node',
      // The Node of VS Code 1.80, the oldest `engines.vscode` allows.
      target: 'node16',
      deps: { neverBundle: ['vscode'] },
      loader: { '.html': 'text' },
    },
    {
      // The panel (React, and CodeMirror for the Body), a script the webview loads.
      entry: { webview: './src/webview/index.tsx' },
      format: 'iife',
      platform: 'browser',
      // The Chromium of VS Code 1.80 (Electron 22).
      target: 'chrome108',
      // Everything it imports is meant to be in the one file.
      deps: { onlyBundle: false },
      // React reads it to leave its development checks out.
      define: { 'process.env.NODE_ENV': '"production"' },
      minify: true,
    },
  ],
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    // Every request is a `hono request` subprocess that builds the example app first; under
    // a parallel run the 5s default is contention, not a hung test.
    testTimeout: 60_000,
  },
  lint: {
    ...lint,
    plugins: reactPlugins,
    ignorePatterns: ['**/dist/**'],
    overrides: [
      {
        // An ambient declaration has to be a script: with an import or an export the file is
        // a module, and its `declare module '*.html'` an augmentation of a module that does
        // not exist. A comment cannot say so: the rule reports the file, not a line.
        files: ['src/text.d.ts'],
        rules: { 'import/unambiguous': 'off' },
      },
      // The panel is drawn with React in the webview, a browser.
      reactLint(['src/webview/**']),
      // The halves that only compute, kept apart from the ones that act (`EFFECTS`).
      pureLint(
        [
          'src/constants/**',
          'src/guard/**',
          'src/schema/**',
          'src/types/**',
          'src/utils/**',
          'src/webview/state.ts',
        ],
        EFFECTS,
      ),
      pureComponentLint(['src/webview/components/**'], EFFECTS),
    ],
  },
})
