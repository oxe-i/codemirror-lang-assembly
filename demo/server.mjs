// Serves the demo and runs the x86-64 track's real test runner on the code
// in the editor, the way the Exercism website does.
//
//   node demo/server.mjs --track ../x86-64-assembly --runner ../x86-64-assembly-test-runner
//   node demo/server.mjs --track ../x86-64-assembly --docker
//
// --runner runs bin/run.sh from a checkout of the test runner, which needs
// nasm, gcc, make and python3. --docker runs the runner's image instead
// (exercism/x86-64-assembly-test-runner), with no network, as the website does.
// The server listens on 127.0.0.1 only.

import {createServer} from "node:http"
import {gzipSync} from "node:zlib"
import {readFile, mkdtemp, cp, writeFile, rm, mkdir} from "node:fs/promises"
import {existsSync} from "node:fs"
import {spawn} from "node:child_process"
import {join, dirname, resolve, extname, normalize} from "node:path"
import {tmpdir} from "node:os"
import {fileURLToPath} from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, "dist")
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name)
  return i > 0 ? process.argv[i + 1] : fallback
}
const track = resolve(arg("--track", process.env.X86_TRACK ?? join(here, "../../x86-64-assembly")))
const docker = process.argv.includes("--docker")
const runner = resolve(arg("--runner", process.env.X86_TEST_RUNNER ?? join(here, "../../x86-64-assembly-test-runner")))
const image = arg("--image", "exercism/x86-64-assembly-test-runner")
const port = +arg("--port", "8080")
const TIMEOUT = 20_000

// Build the page first, with the same --track.
await import("./build.mjs")

if (!docker && !existsSync(join(runner, "bin/run.sh"))) {
  console.error(`No test runner at ${runner}. Pass --runner path/to/x86-64-assembly-test-runner, or --docker.`)
  process.exit(1)
}

function run(command, args, options) {
  return new Promise((done) => {
    const child = spawn(command, args, {...options, detached: true, stdio: ["ignore", "pipe", "pipe"]})
    let log = ""
    child.stdout.on("data", (d) => (log += d))
    child.stderr.on("data", (d) => (log += d))
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL")
      } catch {}
      done({timedOut: true, log})
    }, TIMEOUT)
    child.on("close", (code) => {
      clearTimeout(timer)
      done({timedOut: false, code, log})
    })
  })
}

async function runTests(slug, code) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("bad slug")
  const kind = ["practice", "concept"].find((k) => existsSync(join(track, "exercises", k, slug)))
  if (!kind) throw new Error(`no exercise ${slug}`)
  const work = await mkdtemp(join(tmpdir(), "x86-demo-"))
  try {
    const solution = join(work, "solution")
    const output = join(work, "output")
    await cp(join(track, "exercises", kind, slug), solution, {recursive: true})
    await mkdir(output)
    await writeFile(join(solution, `${slug.replace(/-/g, "_")}.asm`), code)
    const started = Date.now()
    const result = docker
      ? await run("docker", ["run", "--rm", "--network", "none", "--read-only", "--tmpfs", "/tmp",
          "-v", `${solution}:/mnt/exercism-iteration`, "-v", `${output}:/mnt/exercism-output`,
          image, slug, "/mnt/exercism-iteration", "/mnt/exercism-output"], {})
      : await run("sh", ["bin/run.sh", slug, solution, output], {cwd: runner})
    const ms = Date.now() - started
    if (result.timedOut) {
      return {version: 3, status: "error", message: `The tests took longer than ${TIMEOUT / 1000} seconds and were stopped.`, tests: [], ms}
    }
    try {
      return {...JSON.parse(await readFile(join(output, "results.json"), "utf8")), ms}
    } catch {
      return {version: 3, status: "error", message: result.log || "The test runner wrote no results.", tests: [], ms}
    }
  } finally {
    await rm(work, {recursive: true, force: true})
  }
}

const TYPES = {".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css"}

createServer(async (req, res) => {
  try {
    if (req.method == "POST" && req.url == "/run") {
      let body = ""
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1_000_000) throw new Error("too large")
      }
      const {slug, code} = JSON.parse(body)
      const results = await runTests(slug, String(code))
      res.writeHead(200, {"content-type": "application/json"})
      return res.end(JSON.stringify(results))
    }
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "")
    const file = join(dist, path == "/" ? "index.html" : path)
    if (!file.startsWith(dist)) throw new Error("outside")
    let data = await readFile(file)
    const headers = {"content-type": TYPES[extname(file)] ?? "application/octet-stream"}
    // Compressed, as a real server sends it, so the sizes the page shows are
    // the ones a visitor would download.
    if (/\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) {
      data = gzipSync(data)
      headers["content-encoding"] = "gzip"
    }
    res.writeHead(200, headers)
    res.end(data)
  } catch (e) {
    res.writeHead(e.code == "ENOENT" ? 404 : 500, {"content-type": "text/plain"})
    res.end(String(e.message ?? e))
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Demo on http://localhost:${port}/ (tests run with ${docker ? `docker image ${image}` : runner})`)
})
