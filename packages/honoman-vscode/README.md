# Honoman

> **Unofficial.** Not a Hono project.

Run the `hono request` code blocks of a Markdown file from VS Code. No server needed.

````md
```bash
hono request -X POST -P /api/todos \
  -H 'Content-Type: application/json' \
  -d '{"title":"Try Honoman"}' \
  src/index.ts
```
````

- **▶ Send** runs the block and shows the response in a side panel.
- **✎ Edit** opens the request as a form. Sending from the form rewrites the block.

Both appear above each block, in the editor and in the Markdown preview.

## Requirements

[`@hono/cli`](https://github.com/honojs/cli) installed in the project the Markdown file belongs to.

## Settings

| Setting                 | Default |                                         |
| ----------------------- | ------- | --------------------------------------- |
| `honoman.writeResponse` | `false` | Also write the response below the block |

## License

MIT
