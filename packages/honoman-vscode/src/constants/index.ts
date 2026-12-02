// The patterns and names more than one module reads.

export const FENCE_OPEN = /^```(?:bash|sh|shell)\s*$/u

export const FENCE_CLOSE = /^```\s*$/u

export const HONO_REQUEST = /^\s*hono\s+request\b/u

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
