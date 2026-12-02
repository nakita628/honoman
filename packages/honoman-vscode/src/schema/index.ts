// The shapes of the values that cross a boundary: a message between the panel and the
// extension, the output of a command, a link of the preview. Such a value is read through
// its schema (`read` in guard/index.ts), and its type (types/index.ts) is the one the schema
// gives.
//
// What a schema or a field of one is, it says itself: its `title` and `description` are part
// of the schema, where `getTitle` / `getDescription` of valibot can read them, and not a
// comment beside it. A test holds every schema of this file to that.
//
// oxlint-disable-next-line import/no-namespace -- a valibot schema is written `v.object(...)`: the namespace is how the library is meant to be read, and the bundler still drops what is not used
import * as v from 'valibot'

export const JsonSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.title('JSON'),
  v.description('A text that is JSON, read into its value.'),
)

export const PairSchema = v.pipe(
  v.tuple([v.string(), v.string()]),
  v.title('Pair'),
  v.description('A name and its value: a query parameter, a header.'),
  v.examples([['Content-Type', 'application/json']]),
)

export const FormSchema = v.pipe(
  v.object({
    method: v.pipe(
      v.string(),
      v.description('The HTTP method, upper case.'),
      v.examples(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH']),
    ),
    path: v.pipe(
      v.string(),
      v.description('The request path, without its query.'),
      v.examples(['/api/todos']),
    ),
    query: v.pipe(v.array(PairSchema), v.description('The query parameters, decoded.')),
    headers: v.pipe(v.array(PairSchema), v.description('The request headers.')),
    body: v.pipe(v.string(), v.description('The request body. Empty for none.')),
    file: v.pipe(
      v.string(),
      v.description('The Hono app file, the last argument of `hono request`.'),
      v.examples(['src/index.ts']),
    ),
    json: v.pipe(v.boolean(), v.description('Whether the command carries `-J` itself.')),
  }),
  v.title('Form'),
  v.description('The values of a request form.'),
)

const HeadersSchema = v.pipe(
  v.record(v.string(), v.pipe(v.unknown(), v.transform(String))),
  v.title('Headers'),
  v.description('The headers of a response: every value as a string.'),
)

export const JsonOutputSchema = v.pipe(
  JsonSchema,
  v.object({
    status: v.pipe(v.number(), v.description('The HTTP status of the response.')),
    headers: HeadersSchema,
    body: v.pipe(
      v.unknown(),
      v.description('An object when the response is JSON, a string otherwise.'),
    ),
  }),
  v.title('JSON output'),
  v.description('What `hono request -J` prints.'),
)

export const OutputSchema = v.pipe(
  v.object({
    lang: v.pipe(
      v.picklist(['json', 'text']),
      v.description('What the body is drawn as: highlighted JSON, or plain text.'),
    ),
    body: v.pipe(v.string(), v.description('The body. JSON is pretty-printed.')),
  }),
  v.title('Output'),
  v.description('What a response looks like once it is ready to be shown.'),
)

export const StructuredOutputSchema = v.pipe(
  v.object({
    ...OutputSchema.entries,
    status: v.pipe(v.number(), v.description('The HTTP status of the response.')),
    statusText: v.pipe(
      v.string(),
      v.description('The name of the status. Empty for a status that has none.'),
      v.examples(['OK', 'Not Found']),
    ),
    headers: HeadersSchema,
  }),
  v.title('Structured output'),
  v.description('The output of `hono request -J`: the response with its status and headers.'),
)

export const RunResultSchema = v.pipe(
  v.object({
    response: v.pipe(
      v.union([StructuredOutputSchema, OutputSchema]),
      v.description(
        'What to show: the response with its status and headers when `-J` could be read.',
      ),
    ),
    time: v.pipe(
      v.number(),
      v.description(
        'How long the command took, in milliseconds. `hono request` builds the app on every run, so this is not the response time of the API.',
      ),
    ),
  }),
  v.title('Run result'),
  v.description('The result of running one block.'),
)

export const PanelMessageSchema = v.pipe(
  v.variant('type', [
    v.pipe(
      v.object({ type: v.literal('load'), form: FormSchema }),
      v.description('The form of the block the panel shows from now on.'),
    ),
    v.pipe(
      // Optional, not `undefined`: a message reaches the panel as JSON, which leaves such a
      // key out.
      v.object({ type: v.literal('result'), result: v.optional(RunResultSchema) }),
      v.description('The result of the last run, or none for a block that has not run yet.'),
    ),
    v.pipe(
      v.object({ type: v.literal('busy'), busy: v.boolean() }),
      v.description('Whether a request is on its way.'),
    ),
  ]),
  v.title('Panel message'),
  v.description('What the extension tells the panel.'),
)

export const HostMessageSchema = v.pipe(
  v.variant('type', [
    v.pipe(
      v.object({ type: v.literal('ready') }),
      v.description('The panel has loaded and asks for its state.'),
    ),
    v.pipe(
      v.object({ type: v.literal('cancel') }),
      v.description('Stop the request that is on its way.'),
    ),
    v.pipe(
      v.object({ type: v.literal('copy'), text: v.string() }),
      v.description('Put `text` on the clipboard.'),
    ),
    v.pipe(
      v.object({ type: v.literal('send'), form: FormSchema }),
      v.description('Rewrite the block to `form` and run it.'),
    ),
  ]),
  v.title('Host message'),
  v.description('What the panel tells the extension.'),
)

export const PreviewLinkSchema = v.pipe(
  v.object({
    token: v.pipe(
      v.string(),
      v.description('The token of this start of the extension, which only its own links carry.'),
    ),
    line: v.pipe(
      v.string(),
      v.digits(),
      v.transform(Number),
      v.description('The line of the opening fence, 0-based.'),
    ),
    doc: v.pipe(
      v.string(),
      v.nonEmpty(),
      v.description('The URI of the Markdown document, base64url.'),
    ),
  }),
  v.title('Preview link'),
  v.description('The query of a ▶ Send / ✎ Edit link of the Markdown preview.'),
)
