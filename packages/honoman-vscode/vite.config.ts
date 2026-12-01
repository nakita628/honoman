import { defineConfig } from 'vite-plus'

import { lint } from '../../lint/rules.ts'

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
    ignorePatterns: ['**/dist/**'],
    overrides: [
      {
        // An ambient declaration has to be a script: with an import or an export the file is
        // a module, and its `declare module '*.html'` an augmentation of a module that does
        // not exist. A comment cannot say so: the rule reports the file, not a line.
        files: ['src/text.d.ts'],
        rules: { 'import/unambiguous': 'off' },
      },
      {
        // The panel runs in the webview, a browser.
        files: ['src/webview/**'],
        env: { browser: true },
      },
    ],
  },
})
