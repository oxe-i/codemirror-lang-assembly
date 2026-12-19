// Builds the demo into demo/dist: the page, its bundle (split as the Exercism
// website splits it) and exercises.json, read from a checkout of the x86-64
// track.
//
//   node demo/build.mjs --track ../x86-64-assembly
//
// demo/server.mjs runs it before it starts.

import * as esbuild from "esbuild"
import {readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, copyFileSync} from "node:fs"
import {join, dirname, resolve} from "node:path"
import {fileURLToPath} from "node:url"
import {gzipSync} from "node:zlib"

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, "dist")
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name)
  return i > 0 ? process.argv[i + 1] : fallback
}
const track = resolve(arg("--track", process.env.X86_TRACK ?? join(here, "../../x86-64-assembly")))
if (!existsSync(join(track, "config.json"))) {
  console.error(`No x86-64 track at ${track}. Pass --track path/to/x86-64-assembly.`)
  process.exit(1)
}

rmSync(out, {recursive: true, force: true})
mkdirSync(out, {recursive: true})

const result = await esbuild.build({
  entryPoints: [join(here, "main.js")],
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  outdir: out,
  entryNames: "[name]",
  chunkNames: "[name]-[hash]",
  metafile: true
})
copyFileSync(join(here, "index.html"), join(out, "index.html"))

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "")
const config = JSON.parse(readFileSync(join(track, "config.json"), "utf8"))
const exercises = []
for (const kind of ["concept", "practice"]) {
  for (const e of config.exercises[kind]) {
    if (e.status == "deprecated") continue
    const dir = join(track, "exercises", kind, e.slug)
    const snake = e.slug.replace(/-/g, "_")
    const stub = read(join(dir, `${snake}.asm`))
    if (!stub) continue
    exercises.push({
      slug: e.slug,
      name: e.name,
      kind,
      instructions: [read(join(dir, ".docs/introduction.md")), read(join(dir, ".docs/instructions.md")), read(join(dir, ".docs/instructions.append.md"))]
        .filter(Boolean)
        .join("\n\n"),
      stub,
      tests: read(join(dir, `${snake}_test.c`))
    })
  }
}
writeFileSync(join(out, "exercises.json"), JSON.stringify(exercises))

for (const [file, info] of Object.entries(result.metafile.outputs)) {
  const gz = gzipSync(readFileSync(file)).length
  console.log(`${file.replace(out + "/", "")}: ${(info.bytes / 1024).toFixed(1)} KB, ${(gz / 1024).toFixed(1)} KB gzipped`)
}
console.log(`exercises.json: ${exercises.length} exercises from ${track}`)
