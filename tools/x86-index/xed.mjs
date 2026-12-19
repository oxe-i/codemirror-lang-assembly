// Extracts, from Intel XED's data files (Apache-2.0), which status flags each
// instruction reads and writes, into xed-flags.json next to this script.
//
//   git clone --depth 1 https://github.com/intelxed/xed
//   node tools/x86-index/xed.mjs path/to/xed
//
// Each entry maps a XED iclass (ADD, CMOVNBE, REP_STOSB...) to a map from flag
// to what the instruction does with it: "tst" (reads it), "mod" (sets it from
// the result), "0", "1", "u" (leaves it undefined), "pop" (loads it from the
// stack). A flag can have several, from different forms: a shift by 1 sets OF,
// a shift by more leaves it undefined.

import {readFileSync, readdirSync, statSync, writeFileSync} from "node:fs"
import {join, dirname} from "node:path"
import {fileURLToPath} from "node:url"

const xed = process.argv[2]
if (!xed) {
  console.error("usage: node tools/x86-index/xed.mjs path/to/xed")
  process.exit(1)
}

const FLAGS = new Set(["of", "sf", "zf", "af", "pf", "cf", "df", "if"])

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* files(path)
    else if (name.endsWith(".txt")) yield path
  }
}

const out = {}
for (const file of files(join(xed, "datafiles"))) {
  let iclass = null
  for (const line of readFileSync(file, "utf8").split("\n")) {
    let m
    if ((m = /^\s*ICLASS\s*:\s*(\w+)/.exec(line))) {
      iclass = m[1]
      out[iclass] ??= {}
    } else if (iclass && (m = /^\s*FLAGS\s*:(.*)$/.exec(line))) {
      for (const group of m[1].matchAll(/\[([^\]]*)\]/g)) {
        for (const token of group[1].trim().split(/\s+/)) {
          const [flag, action] = token.toLowerCase().split("-")
          if (!FLAGS.has(flag) || !action) continue
          const actions = (out[iclass][flag] ??= [])
          if (!actions.includes(action)) actions.push(action)
        }
      }
    } else if (/^\s*}/.test(line)) iclass = null
  }
}

const commit = (() => {
  try {
    return readFileSync(join(xed, ".git/HEAD"), "utf8").trim()
  } catch {
    return "unknown"
  }
})()
const target = join(dirname(fileURLToPath(import.meta.url)), "xed-flags.json")
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(target, JSON.stringify({source: "https://github.com/intelxed/xed (Apache-2.0)", flags: sorted}, null, 0) + "\n")
console.log(`${Object.keys(sorted).length} iclasses`)
