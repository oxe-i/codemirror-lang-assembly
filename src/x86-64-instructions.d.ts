// The instruction index, a separate entry point of this package so that it
// loads only when needed. src/data/x86-64-instructions.js is copied to
// dist/ by the build.
declare module "@exercism/codemirror-lang-assembly/x86-64-instructions" {
  const index: Record<string, readonly [effect: string, note: string, flags: string, forms: string]>
  export default index
}
