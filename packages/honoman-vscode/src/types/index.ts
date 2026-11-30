// The types of Honoman, in one place: what the modules hand to one another.

/** A `hono request` block. Lines are 0-based. */
export type Block = {
  /** The line of the opening fence. */
  readonly line: number
  /** The line of the closing fence, or the line count when the fence is never closed. */
  readonly end: number
  /** The text between the fences. */
  readonly code: string
  /** The ```json / ```text block that follows, with only blank lines between. */
  readonly response?: { readonly start: number; readonly end: number }
}

/** What a response looks like once it is ready to be shown or written. */
export type Output = {
  readonly lang: 'json' | 'text'
  readonly body: string
}

/** The output of `hono request -J`: the response with its status and headers. */
export type StructuredOutput = Output & {
  readonly status: number
  readonly headers: { readonly [k: string]: string }
}

/** The values of a request form. */
export type Form = {
  readonly method: string
  /** The request path, query string included. */
  readonly path: string
  /** One `Name: value` per line. */
  readonly headers: string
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
   * What to write below the block: the output of the command as the Markdown has it, so the
   * body alone when `-J` was only added to run it.
   */
  readonly written: Output
  /**
   * How long the command took, in milliseconds. `hono request` builds the app on every run,
   * so this is not the response time of the API.
   */
  readonly time: number
  /** Whether the command ran and exited with 0. */
  readonly ok: boolean
  /**
   * Whether the command ran as it is written, without `-J`: it has an option that changes
   * what is printed, so there is no status to read.
   */
  readonly raw: boolean
}
