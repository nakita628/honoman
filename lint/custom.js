// The conventions of this repository a glob cannot express (an oxlint JS plugin, using the
// alpha ESLint-compatible API). Each rule reads the shape of the code from the AST.
//
// The first half is the structural half of the plugin of nakita628/hono-takibi, kept to the
// rules that hold here (the ones about Effect have nothing to read):
//   custom/function-declaration a module-level function is a `function` declaration, not an
//                              anonymous function bound to a const (an annotated const keeps its
//                              contextual type and is allowed)
//   custom/predicate-is-name   a pure boolean predicate reads as a question: `is*`, `has*` or
//                              `can*`
//   custom/type-pascal-case    a `type` alias is PascalCase
//   custom/identifier-case     a variable, a parameter and a function are camelCase, PascalCase
//                              or UPPER_SNAKE_CASE: no snake_case and no stray underscores
//   custom/no-partial-assertion a test compares the whole value
//   custom/no-dangling-doc-reference a comment that names a Markdown file names one that exists
//
// The second half is about what the code costs to run, where no built-in rule looks:
//   custom/no-regexp-in-function a regular expression is a constant of its module, made once,
//                              not once for every call of the function it is written in
//   custom/no-delete           `delete` never appears: it moves an object V8 had a fixed shape
//                              for to its slow dictionary form, for every later read of it
//   custom/no-for-in           `for...in` never appears: it walks the prototype chain and
//                              yields keys as strings; `Object.keys` / `Object.entries` do not
//   custom/no-top-level-effect a module does nothing when it is imported: what it runs is in a
//                              function its entry calls. Importing the bundle is the cost of
//                              activating the extension and of opening the panel
//   custom/effect-deps         an effect of React names what it depends on. Without the list it
//                              runs again after every draw
//   custom/no-current-time     `new Date()` never appears in code that only computes: the time
//                              is given to it (`Date.now` is `no-restricted-properties`)
//
// Tests are exempt from the structural rules and the ones about cost: a test arranges and
// asserts imperatively when that is the clearest way to spell the fixture out.
// `no-partial-assertion` is the one rule that reads only tests.
import { existsSync } from 'node:fs'
import path from 'node:path'

const TEST_FILE = /\.test\.tsx?$/u
// camelCase, PascalCase or UPPER_SNAKE_CASE. A leading `_` marks a binding that is taken out
// of a rest pattern and not read.
const IDENTIFIER_CASE =
  /^[_$]?(?:[a-z][A-Za-z0-9]*|[A-Z][A-Za-z0-9]*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)?$/u
const PREDICATE_PREFIX = /^(is|has|can)[A-Z]/u
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/u
const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
])
// The hooks of React that run after a draw, and so again after every draw when they are
// given no list. `useMemo` and `useCallback` are `react/exhaustive-deps`.
const EFFECT_HOOKS = new Set([
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
  'useImperativeHandle',
])
const COMPARISONS = new Set(['===', '!==', '==', '!=', '<', '<=', '>', '>=', 'instanceof', 'in'])

// `expect.<name>(...)`: each matches a value it has only partly seen.
const ASYMMETRIC_MATCHERS = new Set([
  'stringContaining',
  'stringMatching',
  'objectContaining',
  'arrayContaining',
  'any',
  'anything',
])
// `expect(value.<name>(...))`: each asks a question about part of the value.
const PARTIAL_QUESTIONS = new Set([
  'includes',
  'some',
  'every',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'indexOf',
  'lastIndexOf',
  'startsWith',
  'endsWith',
  'match',
  'matchAll',
  'search',
  'test',
  'has',
])

// A Markdown file named in prose: `README.md`, `../../README.md`, `docs/guides/vendor.md`.
// URLs are taken out first: the page a link names is not a file of this repository.
const URL_IN_TEXT = /\bhttps?:\/\/\S+/gu
const MARKDOWN_REFERENCE = /(?<![\w./-])((?:\.{1,2}\/)?[\w-]+(?:\/[\w.-]+)*\.md)(?![\w-])/gu

function filenameOf(context) {
  return context.filename ?? context.getFilename?.() ?? ''
}

function isTestPath(filename) {
  return TEST_FILE.test(filename)
}

// The directories a reference may be read against: the file's own and every one above it,
// up to the repository root (the first directory holding `.git`).
function searchDirectoriesOf(filename) {
  const directories = []
  let directory = path.dirname(path.resolve(filename))
  for (;;) {
    directories.push(directory)
    const parent = path.dirname(directory)
    if (existsSync(path.join(directory, '.git')) || parent === directory) return directories
    directory = parent
  }
}

function bindingsOf(pattern) {
  if (!pattern) return []
  if (pattern.type === 'Identifier') return [pattern]
  if (pattern.type === 'AssignmentPattern') return bindingsOf(pattern.left)
  if (pattern.type === 'RestElement') return bindingsOf(pattern.argument)
  if (pattern.type === 'TSParameterProperty') return bindingsOf(pattern.parameter)
  if (pattern.type === 'ArrayPattern') return pattern.elements.flatMap(bindingsOf)
  if (pattern.type === 'ObjectPattern') {
    return pattern.properties.flatMap((property) =>
      bindingsOf(property.type === 'RestElement' ? property : property.value),
    )
  }
  return []
}

function enclosingFunction(node) {
  if (!node) return null
  return FUNCTION_TYPES.has(node.type) ? node : enclosingFunction(node.parent)
}

function isExpectCall(node) {
  return (
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'expect'
  )
}

/** The partial question an `expect(...)` argument asks, if it asks one: `includes`, `some`, ... */
function partialQuestionOf(node) {
  if (!node) return null
  if (node.type === 'ChainExpression') return partialQuestionOf(node.expression)
  if (node.type === 'UnaryExpression') return partialQuestionOf(node.argument)
  if (node.type === 'LogicalExpression') {
    return partialQuestionOf(node.left) ?? partialQuestionOf(node.right)
  }
  if (
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    node.callee.property.type === 'Identifier' &&
    PARTIAL_QUESTIONS.has(node.callee.property.name)
  ) {
    return node.callee.property.name
  }
  return null
}

function declarationOf(statement) {
  return statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
}

function isAnonymousFunctionInit(init) {
  return (
    init !== null &&
    init !== undefined &&
    (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')
  )
}

function isBooleanExpression(node) {
  if (!node) return false
  if (node.type === 'Literal') return typeof node.value === 'boolean'
  if (node.type === 'UnaryExpression') return node.operator === '!'
  if (node.type === 'BinaryExpression') return COMPARISONS.has(node.operator)
  if (node.type === 'LogicalExpression') {
    return isBooleanExpression(node.left) && isBooleanExpression(node.right)
  }
  return false
}

// A function whose every `return` yields a boolean literal or a comparison: the shape a
// predicate has before anyone gives it a name.
function returnsBoolean(node) {
  const { body } = node
  if (body?.type !== 'BlockStatement') return false
  const returns = body.body.filter((statement) => statement.type === 'ReturnStatement')
  return returns.length > 0 && returns.every((statement) => isBooleanExpression(statement.argument))
}

/** The name a call is made by: `useEffect(...)` and `React.useEffect(...)` are both `useEffect`. */
function calleeNameOf(node) {
  if (node.callee.type === 'Identifier') return node.callee.name
  if (node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier') {
    return node.callee.property.name
  }
  return null
}

// oxlint-disable-next-line import/no-default-export -- oxlint loads a JS plugin through its default export
export default {
  meta: { name: 'custom' },
  rules: {
    // Purpose: make a module-level function a named declaration: it hoists and shows up by
    //          name in stack traces. A const with a type annotation keeps its contextual type.
    // NG:      const toKey = (name: string) => name.toLowerCase()
    // OK:      function toKey(name: string) { return name.toLowerCase() }
    // OK:      const usePanel = create<State>(() => initialState)   // not a function literal
    'function-declaration': {
      meta: { docs: { description: 'module-level functions are function declarations' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          Program(node) {
            for (const statement of node.body) {
              const declaration = declarationOf(statement)
              if (declaration?.type !== 'VariableDeclaration') continue
              for (const declarator of declaration.declarations) {
                if (declarator.id.type !== 'Identifier' || declarator.id.typeAnnotation) continue
                if (!isAnonymousFunctionInit(declarator.init)) continue
                context.report({
                  node: declarator.id,
                  message: `Declare \`${declarator.id.name}\` as \`function ${declarator.id.name}(...) { ... }\`. A named declaration reads as what it is, hoists, and shows up by name in stack traces; an anonymous function bound to a const is only warranted when the const carries a contextual type annotation.`,
                })
              }
            }
          },
        }
      },
    },
    // Purpose: make a function that answers yes/no read as a question at the call site.
    // NG:      function filled(pair: Pair) { return pair[0] !== '' }
    // OK:      function isFilled(pair: Pair) { return pair[0] !== '' }
    'predicate-is-name': {
      meta: { docs: { description: 'a pure boolean predicate reads as a question' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          FunctionDeclaration(node) {
            if (!node.id || PREDICATE_PREFIX.test(node.id.name) || !returnsBoolean(node)) return
            context.report({
              node: node.id,
              message: `\`${node.id.name}\` answers a yes/no question, so name it \`is\`/\`has\`/\`can\` — e.g. \`is${node.id.name[0].toUpperCase()}${node.id.name.slice(1)}\` — and the call site reads as the question it asks.`,
            })
          },
        }
      },
    },
    // Purpose: name every type alias the same way, so a type reads as a type.
    // NG:      type runResult = { ... }
    // OK:      type RunResult = { ... }
    'type-pascal-case': {
      meta: { docs: { description: 'a type alias is PascalCase' } },
      create(context) {
        return {
          TSTypeAliasDeclaration(node) {
            if (!node.id || PASCAL_CASE.test(node.id.name)) return
            context.report({
              node: node.id,
              message: `Name the type \`${node.id.name}\` in PascalCase, the way every other type here is written.`,
            })
          },
        }
      },
    },
    // Purpose: keep one casing for bindings: no snake_case and no stray underscores.
    // NG:      const status_text = STATUS_CODES[status]
    // OK:      const statusText = STATUS_CODES[status]
    // OK:      const FormSchema = v.object({})   // PascalCase for a schema or a component
    // OK:      const FENCE_OPEN = /^```/u        // UPPER_SNAKE_CASE for a module constant
    'identifier-case': {
      meta: { docs: { description: 'bindings are camelCase, PascalCase or UPPER_SNAKE_CASE' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        function check(identifiers) {
          for (const identifier of identifiers) {
            if (IDENTIFIER_CASE.test(identifier.name)) continue
            context.report({
              node: identifier,
              message: `Name \`${identifier.name}\` in camelCase (PascalCase for a schema or a component, UPPER_SNAKE_CASE for a module constant). An underscore inside a name is the casing of another language, and one at either end promises a privacy JavaScript does not keep.`,
            })
          }
        }
        function checkFunction(node) {
          check([...(node.id ? [node.id] : []), ...node.params.flatMap(bindingsOf)])
        }
        return {
          VariableDeclarator(node) {
            check(bindingsOf(node.id))
          },
          FunctionDeclaration: checkFunction,
          FunctionExpression: checkFunction,
          ArrowFunctionExpression: checkFunction,
          CatchClause(node) {
            check(bindingsOf(node.param))
          },
        }
      },
    },
    // Purpose: make a test compare the whole value, so a regression in the rest cannot pass.
    // NG:      expect(command.includes('-X POST')).toBe(true)
    // NG:      expect(result).toStrictEqual(expect.objectContaining({ status: 200 }))
    // OK:      expect(command).toBe('hono request -X POST src/index.ts')
    'no-partial-assertion': {
      meta: { docs: { description: 'a test compares the whole value' } },
      create(context) {
        if (!isTestPath(filenameOf(context))) return {}
        return {
          CallExpression(node) {
            if (isExpectCall(node)) {
              const question = partialQuestionOf(node.arguments[0])
              if (question) {
                context.report({
                  node,
                  message: `\`expect(value.${question}(...))\` checks one part of the value and lets a regression in the rest pass. Compare the whole value with toBe / toStrictEqual.`,
                })
              }
              return
            }
            const name =
              node.callee.type === 'MemberExpression' &&
              node.callee.object.type === 'Identifier' &&
              node.callee.object.name === 'expect' &&
              node.callee.property.type === 'Identifier'
                ? node.callee.property.name
                : null
            if (name && ASYMMETRIC_MATCHERS.has(name)) {
              context.report({
                node,
                message: `\`expect.${name}(...)\` matches a value it has only partly seen. Write the whole expected value out.`,
              })
            }
          },
        }
      },
    },
    // Purpose: keep a comment from pointing at a Markdown file that does not exist.
    'no-dangling-doc-reference': {
      meta: { docs: { description: 'a comment names only Markdown files that exist' } },
      create(context) {
        const filename = filenameOf(context)
        return {
          Program() {
            const directories = searchDirectoriesOf(filename)
            for (const comment of context.sourceCode.getAllComments()) {
              const text = comment.value.replaceAll(URL_IN_TEXT, '')
              for (const [, reference] of text.matchAll(MARKDOWN_REFERENCE)) {
                if (directories.some((directory) => existsSync(path.join(directory, reference)))) {
                  continue
                }
                context.report({
                  loc: comment.loc,
                  message: `\`${reference}\` does not exist beside this file or in any directory above it. Write the reason out here, or name the document that holds it.`,
                })
              }
            }
          },
        }
      },
    },
    // Purpose: make a regular expression once. A literal inside a function is a new RegExp
    //          object on every call: for a function that runs for every line of a document, or
    //          on every key typed, that is an allocation each time for a value that never
    //          changes.
    // NG:      function isJson(text: string) { return /^\s*[[{]/u.test(text) }
    // OK:      const JSON_START = /^\s*[[{]/u
    //          function isJson(text: string) { return JSON_START.test(text) }
    'no-regexp-in-function': {
      meta: { docs: { description: 'a regular expression is a constant of its module' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        function check(node) {
          if (!enclosingFunction(node.parent)) return
          context.report({
            node,
            message:
              'Make this regular expression a constant of the module. Written inside a function it is a new RegExp on every call, for a value that is the same each time.',
          })
        }
        return {
          Literal(node) {
            if (node.regex) check(node)
          },
          NewExpression(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'RegExp') check(node)
          },
        }
      },
    },
    // Purpose: keep every object in the fixed shape V8 gave it. `delete` moves the object to
    //          dictionary mode, and every later read of it takes the slow path.
    // NG:      delete headers['content-length']
    // OK:      const { 'content-length': _length, ...rest } = headers
    // OK:      Object.fromEntries(Object.entries(headers).filter(([name]) => name !== skipped))
    'no-delete': {
      meta: { docs: { description: '`delete` is not used' } },
      create(context) {
        return {
          UnaryExpression(node) {
            if (node.operator !== 'delete') return
            context.report({
              node,
              message:
                '`delete` turns an object V8 had a fixed shape for into a dictionary, which slows every later read of it. Build the object without the property instead (a rest pattern, or `Object.fromEntries` over the entries that stay).',
            })
          },
        }
      },
    },
    // Purpose: walk the keys an object has, not the ones it inherits. `for...in` goes up the
    //          prototype chain and is the slowest way to enumerate an object.
    // NG:      for (const name in headers) { ... }
    // OK:      for (const name of Object.keys(headers)) { ... }
    'no-for-in': {
      meta: { docs: { description: '`for...in` is not used' } },
      create(context) {
        return {
          ForInStatement(node) {
            context.report({
              node,
              message:
                '`for...in` walks the prototype chain too, and is the slowest way to enumerate an object. Loop over `Object.keys` / `Object.entries` with `for...of`.',
            })
          },
        }
      },
    },
    // Purpose: make importing a module cost nothing but its declarations. What the extension
    //          host loads at activation, and what the webview loads when the panel opens, is
    //          every module of the bundle: a statement at the top of one of them runs then,
    //          whether or not anything needed it. What runs is in a function the entry calls.
    // NG:      globalThis.addEventListener('message', onMessage)   // at the top of a module
    // OK:      export function listen() { globalThis.addEventListener('message', onMessage) }
    'no-top-level-effect': {
      meta: { docs: { description: 'a module does nothing when it is imported' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          Program(node) {
            for (const statement of node.body) {
              if (statement.type !== 'ExpressionStatement' || statement.directive) continue
              context.report({
                node: statement,
                message:
                  'A module does nothing when it is imported: this statement runs as soon as the bundle loads, whether or not anything asked for it. Put it in a function and let the entry of the bundle call it.',
              })
            }
          },
        }
      },
    },
    // Purpose: make an effect say when it runs. With no list it runs again after every draw,
    //          which for an effect that mounts an editor or adds a listener means tearing it
    //          down and building it again on every key.
    // NG:      useEffect(() => { ... })
    // OK:      useEffect(() => { ... }, [])
    // OK:      useEffect(() => { ... }, [response])
    'effect-deps': {
      meta: { docs: { description: 'an effect of React is given its dependencies' } },
      create(context) {
        return {
          CallExpression(node) {
            const name = calleeNameOf(node)
            if (!name || !EFFECT_HOOKS.has(name)) return
            if (node.arguments.at(-1)?.type === 'ArrayExpression') return
            context.report({
              node,
              message: `Give \`${name}\` the list of what it depends on as its last argument (\`[]\` for once). Without it the effect runs again after every draw.`,
            })
          },
        }
      },
    },
    // Purpose: keep code that only computes the same on every call. The time is an argument.
    // NG:      function stamp() { return new Date().toISOString() }
    // OK:      function stamp(now: number) { return new Date(now).toISOString() }
    'no-current-time': {
      meta: { docs: { description: 'pure code does not read the clock' } },
      create(context) {
        return {
          NewExpression(node) {
            if (node.callee.type !== 'Identifier' || node.callee.name !== 'Date') return
            if (node.arguments.length > 0) return
            context.report({
              node,
              message:
                '`new Date()` reads the clock, so the function is not the same on every call. Take the time as an argument.',
            })
          },
        }
      },
    },
  },
}
