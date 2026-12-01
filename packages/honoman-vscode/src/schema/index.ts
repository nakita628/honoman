// The shapes of the values that cross a boundary: a message between the panel and the
// extension, the output of a command, a link of the preview. Such a value is read through
// its schema (`read` in guard/index.ts), and its type (types/index.ts) is the one the schema
// gives.
//
// oxlint-disable-next-line import/no-namespace -- a valibot schema is written `v.object(...)`: the namespace is how the library is meant to be read, and the bundler still drops what is not used
import * as v from 'valibot'

/** A text that is JSON, read into its value. */
export const JsonSchema = v.pipe(v.string(), v.parseJson())

/** A name and its value: a query parameter, a header. */
export const PairSchema = v.tuple([v.string(), v.string()])

/** The values of a request form. */
export const FormSchema = v.object({
  method: v.string(),
  /** The request path, without its query. */
  path: v.string(),
  query: v.array(PairSchema),
  headers: v.array(PairSchema),
  body: v.string(),
  /** The Hono app file, the last argument of `hono request`. */
  file: v.string(),
  /** Whether the command carries `-J` itself. */
  json: v.boolean(),
})

/** The headers of a response: every value as a string. */
const HeadersSchema = v.record(v.string(), v.pipe(v.unknown(), v.transform(String)))

/** What `hono request -J` prints. `body` is an object when the response is JSON. */
export const JsonOutputSchema = v.pipe(
  JsonSchema,
  v.object({ status: v.number(), headers: HeadersSchema, body: v.unknown() }),
)

/** What a response looks like once it is ready to be shown. */
export const OutputSchema = v.object({
  lang: v.picklist(['json', 'text']),
  body: v.string(),
})

/** The output of `hono request -J`: the response with its status and headers. */
export const StructuredOutputSchema = v.object({
  ...OutputSchema.entries,
  status: v.number(),
  headers: HeadersSchema,
})

/** The result of running one block. */
export const RunResultSchema = v.object({
  /** What to show: the response with its status and headers when `-J` could be read. */
  response: v.union([StructuredOutputSchema, OutputSchema]),
  /**
   * How long the command took, in milliseconds. `hono request` builds the app on every run,
   * so this is not the response time of the API.
   */
  time: v.number(),
})

/** What the extension tells the panel. */
export const PanelMessageSchema = v.variant('type', [
  v.object({ type: v.literal('load'), form: FormSchema }),
  // The result of the last run, or none for a block that has not run yet. Optional, not
  // `undefined`: a message reaches the panel as JSON, which leaves such a key out.
  v.object({ type: v.literal('result'), result: v.optional(RunResultSchema) }),
  v.object({ type: v.literal('busy'), busy: v.boolean() }),
])

/** What the panel tells the extension. */
export const HostMessageSchema = v.variant('type', [
  /** The panel has loaded and asks for its state. */
  v.object({ type: v.literal('ready') }),
  v.object({ type: v.literal('copy'), text: v.string() }),
  v.object({ type: v.literal('send'), form: FormSchema }),
])

/** The query of a ▶ Send / ✎ Edit link of the Markdown preview. */
export const PreviewLinkSchema = v.object({
  token: v.string(),
  /** The line of the opening fence, 0-based. */
  line: v.pipe(v.string(), v.digits(), v.transform(Number)),
  /** The URI of the Markdown document, base64url. */
  doc: v.pipe(v.string(), v.nonEmpty()),
})
