![img](https://raw.githubusercontent.com/nakita628/honoman/refs/heads/main/assets/icon/honoman.png)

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
- **✎ Edit** opens the request as a form. Sending from the form runs it as the form reads; the Markdown file is not changed.

Both appear above each block, in the editor and in the Markdown preview.

While a request is on its way, **Send** in the panel is **Cancel**. A command that takes longer
than `honoman.timeout` (30 seconds unless set, `0` to wait for ever) is stopped.

## Requirements

[`@hono/cli`](https://github.com/honojs/cli) installed in the project the Markdown file belongs to.

## License

Distributed under the MIT License. See [LICENSE](https://github.com/nakita628/honoman?tab=MIT-1-ov-file) for more information.
