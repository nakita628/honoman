// The bundler loads an `.html` file as its text (`loader` in vite.config.ts).
declare module '*.html' {
  const text: string
  export default text
}
