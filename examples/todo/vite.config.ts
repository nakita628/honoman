import { defineConfig } from 'vite-plus'

import { lint } from '../../lint/rules.ts'

// oxlint-disable-next-line import/no-default-export -- Vite resolves the config through its default export
export default defineConfig({
  lint: {
    ...lint,
    rules: {
      ...lint.rules,
      // A Hono app is built at the top of its module (`app.get(...)`), in the documentation
      // of Hono and in the apps this example stands for.
      'custom/no-top-level-effect': 'off',
      // `c` is how every Hono handler names its Context, in the documentation of Hono and in
      // the apps this example stands for; the other one-letter names stay as the shared list
      // has them.
      'id-length': [
        'error',
        {
          min: 2,
          properties: 'never',
          exceptions: ['_', 'c', 'k', 'v', 's', 'p', 'n', 'm', 'i', 'a', 'b'],
        },
      ],
    },
  },
})
