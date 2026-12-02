// Builds the `.vsix` from `dist`, where `vp pack` has put the bundled extension.
//
// The manifest in the package is not package.json as it is: the bundle has no dependencies
// left to install, and `main` is relative to the root of the package.
import fsp from 'node:fs/promises'
import path from 'node:path'

import { createVSIX } from '@vscode/vsce'

import manifest from '../package.json' with { type: 'json' }

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
const vsix = path.join(root, `honoman-${manifest.version}.vsix`)

const {
  private: _private,
  type: _type,
  scripts: _scripts,
  devDependencies: _dev,
  ...kept
} = manifest

await fsp.writeFile(
  path.join(dist, 'package.json'),
  `${JSON.stringify({ ...kept, main: './extension.cjs', files: ['extension.cjs', 'webview.iife.js', 'README.md', 'LICENSE', 'icon.png'] }, null, 2)}\n`,
)
await fsp.copyFile(path.join(root, 'README.md'), path.join(dist, 'README.md'))
await fsp.copyFile(path.join(root, '../../LICENSE'), path.join(dist, 'LICENSE'))
// The Marketplace wants a square PNG: the icon of the README is wider than it is tall.
await fsp.copyFile(
  path.join(root, '../../assets/icon/honoman-square.png'),
  path.join(dist, 'icon.png'),
)

// `dependencies: false`: there are none, and vsce would ask npm about a pnpm workspace.
await createVSIX({ cwd: dist, packagePath: vsix, dependencies: false })
