import { defineConfig } from 'vite-plus'

import type { Wall } from '../../lint/boundary.ts'
import { boundaryLint } from '../../lint/boundary.ts'
import { pureLint } from '../../lint/pure.ts'
import { reactLint, reactPlugins } from '../../lint/react.ts'
import { lint } from '../../lint/rules.ts'

// The half that runs in the extension host of VS Code, on Node.
const HOST = ['**/core/**', '**/panel/**', '**/preview/**', '**/extension.js']

// The modules that act on the world: they run a command, talk to VS Code, or touch the page.
const EFFECTS = [...HOST, '**/effects/**']

// What the extension host may not reach: the panel is a script of a browser. Its page alone
// crosses, as text.
const hostWalls: readonly Wall[] = [
  {
    group: [
      'react',
      'react/*',
      'react-dom',
      'react-dom/*',
      'zustand',
      'zustand/*',
      'codemirror',
      '@codemirror/*',
      '@lezer/*',
      '**/webview/**',
      '!**/webview/index.html',
    ],
    message:
      'This runs in the extension host: the panel and what it is drawn with are a script of the webview.',
  },
]

const hostGlobals = [
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'requestAnimationFrame',
  'requestIdleCallback',
  'acquireVsCodeApi',
].map((name) => ({
  name,
  message: 'This runs in the extension host, which has no page.',
}))

// `core` runs a command and nothing else: it is tested with no VS Code.
const coreWalls: readonly Wall[] = [
  ...hostWalls,
  {
    group: ['vscode', '**/panel/**', '**/preview/**', '**/extension.js'],
    message:
      'core runs a command on Node alone: what talks to VS Code calls it, not the other way round.',
  },
]

// What the webview may not reach: it is a browser, and talks to the extension in messages.
const webviewWalls: readonly Wall[] = [
  {
    group: ['vscode', 'node:*', ...HOST],
    message:
      'This runs in the webview, a browser: the extension is reached with a message (effects/host.ts).',
  },
]

const storeWall: Wall = {
  group: ['zustand', 'zustand/*'],
  message: 'The store is made in effects/store.ts and nowhere else.',
}

const readStoreWall: Wall = {
  group: ['**/store.js'],
  importNames: ['usePanel'],
  message:
    'App (effects/app.tsx) is the one component that reads the store: the rest is given props.',
}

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
    // e2e: the panel in a browser, which needs the bundle (`pnpm test` builds it first).
    include: ['src/**/*.test.ts', 'e2e/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    // Every request is a `hono request` subprocess that builds the example app first; under
    // a parallel run the 5s default is contention, not a hung test.
    testTimeout: 60_000,
    // One file at a time: a Chromium and a VS Code beside the builds of `hono request` are
    // more than a container has memory for, and the page that loses is one that crashes.
    fileParallelism: false,
    coverage: {
      // The half that only computes, which a test reaches with no VS Code and no browser.
      // What acts is tested by running it: core against examples/todo, the panel in e2e.
      include: ['src/utils/**', 'src/guard/**', 'src/schema/**', 'src/webview/state.ts'],
      exclude: ['**/*.test.ts'],
      reporter: ['text', 'text-summary'],
      // Where it stands, rounded down: a function no test calls fails the run.
      thresholds: { statements: 99, branches: 90, functions: 100, lines: 99 },
    },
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
      {
        // The two scripts that are run, not imported: what they do, they do at the top. The
        // entry of the webview is the one module of the panel that acts when it loads.
        files: ['src/webview/index.tsx', 'scripts/**'],
        rules: { 'custom/no-top-level-effect': 'off' },
      },
      // The two places the code runs in, kept from each other. A later entry replaces an
      // earlier one for the files they share, so each restates what it keeps.
      boundaryLint(['src/extension.ts', 'src/panel/**', 'src/preview/**'], hostWalls, hostGlobals),
      boundaryLint(['src/core/**'], coreWalls, hostGlobals),
      // The panel is drawn with React in the webview, a browser.
      reactLint(['src/webview/**']),
      boundaryLint(['src/webview/**'], [...webviewWalls, storeWall, readStoreWall]),
      boundaryLint(['src/webview/effects/store.ts'], [...webviewWalls, readStoreWall]),
      boundaryLint(['src/webview/effects/app.tsx'], [...webviewWalls, storeWall]),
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
      pureLint(['src/webview/components/**'], EFFECTS, { components: true }),
      {
        // A test hands its helpers the schemas of valibot, which are not declared readonly.
        files: ['src/**/*.test.ts'],
        rules: { 'typescript/prefer-readonly-parameter-types': 'off' },
      },
      {
        // The callbacks a test hands to the page run in the browser.
        files: ['e2e/**'],
        env: { browser: true },
      },
    ],
  },
})
