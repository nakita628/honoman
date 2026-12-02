# A request that does not come back

The block of e2e/vscode.test.ts for Cancel and for `honoman.timeout`: whatever `hono request`
prints, the command goes on for a minute.

```bash
hono request src/index.ts; sleep 60
```
