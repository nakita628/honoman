// The bundler loads these files as their text: an `.html` file through `loader` in
// vite.config.ts, a stylesheet through the `?inline` of its import.
declare module '*.html' {
  const text: string
  export default text
}

declare module '*.css?inline' {
  const text: string
  export default text
}
