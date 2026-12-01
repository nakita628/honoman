// The types of Honoman, in one place: what the modules hand to one another.

/** A `hono request` block. Lines are 0-based. */
export type Block = {
  /** The line of the opening fence. */
  readonly line: number
  /** The line of the closing fence, or the line count when the fence is never closed. */
  readonly end: number
  /** The text between the fences. */
  readonly code: string
}

/** What a response looks like once it is ready to be shown. */
export type Output = {
  readonly lang: 'json' | 'text'
  readonly body: string
}

/** The output of `hono request -J`: the response with its status and headers. */
export type StructuredOutput = Output & {
  readonly status: number
  readonly headers: { readonly [k: string]: string }
}

/** A name and its value: a query parameter, a header. */
export type Pair = readonly [key: string, value: string]

/** The values of a request form. */
export type Form = {
  readonly method: string
  /** The request path, without its query. */
  readonly path: string
  readonly query: readonly Pair[]
  readonly headers: readonly Pair[]
  readonly body: string
  /** The Hono app file, the last argument of `hono request`. */
  readonly file: string
  /** Whether the command carries `-J` itself. */
  readonly json: boolean
}

/** The result of running one block. */
export type RunResult = {
  /** What to show: the response with its status and headers when `-J` could be read. */
  readonly response: Output | StructuredOutput
  /**
   * How long the command took, in milliseconds. `hono request` builds the app on every run,
   * so this is not the response time of the API.
   */
  readonly time: number
}

/** What the extension tells the panel. */
export type PanelMessage =
  | { readonly type: 'load'; readonly form: Form }
  /** The result of the last run, or `undefined` for a block that has not run yet. */
  | { readonly type: 'result'; readonly result: RunResult | undefined }
  | { readonly type: 'busy'; readonly busy: boolean }

/** What the panel tells the extension. */
export type HostMessage =
  /** The panel has loaded and asks for its state. */
  | { readonly type: 'ready' }
  | { readonly type: 'copy'; readonly text: string }
  | { readonly type: 'send'; readonly form: Form }
