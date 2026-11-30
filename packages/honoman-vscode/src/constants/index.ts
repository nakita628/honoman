// The patterns and names more than one module reads.

export const FENCE_OPEN = /^```(?:bash|sh|shell)\s*$/u

export const FENCE_CLOSE = /^```\s*$/u

export const RESPONSE_OPEN = /^```(?:json|text)\s*$/u

export const HONO_REQUEST = /^\s*hono\s+request\b/u

// The marker hono-request-runner put above a response up to 0.0.4. It is found so that
// replacing the response removes it too.
export const LEGACY_MARKER = '<!-- response -->'

export const DEFAULT_APP_FILE = 'src/api/index.ts'

// With these, `-J` changes what is printed, or the command never ends.
export const RAW_FLAGS = new Set([
  '-i',
  '--include',
  '-I',
  '--head',
  '-o',
  '--output',
  '-O',
  '--remote-name',
  '-w',
  '--watch',
])
