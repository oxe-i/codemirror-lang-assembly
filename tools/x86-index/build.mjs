// Builds src/data/x86-64-instructions.js, the documentation that completion
// and hovers show for each x86-64 mnemonic: a one-line summary, the flags it
// changes and its operand forms.
//
// The operand forms are read from NASM's instruction table, x86/insns.dat
// (BSD-2-Clause). The format of that file changed after 2.16 to use templates,
// so take it from a 2.16 release:
//
//   curl -O https://raw.githubusercontent.com/netwide-assembler/nasm/nasm-2.16.03/x86/insns.dat
//   node tools/x86-index/build.mjs insns.dat
//
// The summaries and flags are in descriptions.mjs, written for this package.

import {readFileSync, writeFileSync, mkdirSync} from "node:fs"
import {dirname, join} from "node:path"
import {fileURLToPath} from "node:url"
import {GENERAL, X87, conditional, describeVector} from "./descriptions.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "../..")
const insnsPath = process.argv[2]
if (!insnsPath) {
  console.error("usage: node tools/x86-index/build.mjs path/to/insns.dat")
  process.exit(1)
}

// The mnemonics completion offers, read from src/x86-64-mnemonics.ts so that
// the two lists can't drift apart.
function readMnemonics() {
  const source = readFileSync(join(root, "src/x86-64-mnemonics.ts"), "utf8")
  const conditions = /const CONDITIONS = "([^"]+)"/.exec(source)[1].split(" ")
  const list = /wordSet\(`([\s\S]*?)`\)/.exec(source)[1]
    .replace(/\$\{conditional\("(\w+)"\)\}/g, (_, prefix) => conditions.map((cc) => prefix + cc).join(" "))
  return [...new Set(list.split(/\s+/).filter(Boolean))]
}

// Flags that mark a line of insns.dat as not available to a 64-bit program,
// a duplicate kept for the disassembler, or not shipped by Intel or AMD today.
// (FUTURE only means "newer than the Pentium 4" in this table, so it stays.)
const SKIP = /\b(NOLONG|ND|UNDOC|OBSOLETE|CYRIX|3DNOW|SSE5|PRIV)\b/

function operand(raw) {
  const op = raw.replace(/\*$/, "").split("|")[0]
  let m
  if (op == "void") return null
  if (op == "unity") return "1"
  if ((m = /^reg_(\w+)$/.exec(op))) return m[1] == "sreg" ? "sreg" : m[1]
  if ((m = /^reg(8|16|32|64)$/.exec(op))) return "r" + m[1]
  if ((m = /^rm(8|16|32|64)$/.exec(op))) return "r/m" + m[1]
  if (op == "mem") return "m"
  if ((m = /^mem(\d+)$/.exec(op))) return "m" + m[1]
  if (op == "mem_offs") return "moffs"
  if ((m = /^(imm|sbyte\w*|udword|sdword)(\d*)$/.exec(op))) return m[1] == "imm" ? "imm" + m[2] : "imm"
  if ((m = /^(xmm|ymm|zmm|mmx|k)reg$/.exec(op))) return m[1] == "mmx" ? "mm" : m[1]
  if ((m = /^krm(\d+)$/.exec(op))) return "k/m" + m[1]
  if ((m = /^(xmm|ymm|zmm|mmx|k)rm(\d*)$/.exec(op))) return (m[1] == "mmx" ? "mm" : m[1]) + "/m" + (m[2] || (m[1] == "mmx" ? "64" : ""))
  if ((m = /^kreg(\d+)$/.exec(op))) return "k"
  if ((m = /^([xyz])mem(\d+)$/.exec(op))) return `vm${m[2]}${m[1]}`
  if (op == "xmm0") return "xmm0"
  if (op == "fpureg") return "st(i)"
  if (op == "fpu0") return "st0"
  return op
}

const WIDTHS = {r8: 8, r16: 16, r32: 32, r64: 64}
const ACCUMULATORS = {al: 8, ax: 16, eax: 32, rax: 64}
const BRANCHES = /^(j\w+|call|loop\w*)$/

// Whether operand `a` is one of the operands that `b` accepts. The manuals
// write one form `r/m64, r64` where the table has a line for the register and
// one for memory, and a line for the short encoding that only takes rax.
function within(a, b) {
  if (a == b) return true
  const rm = /^r\/m(\d+)$/.exec(b)
  if (rm) {
    const w = +rm[1]
    return WIDTHS[a] == w || ACCUMULATORS[a] == w || a == "m" || a == "m" + w
  }
  if (WIDTHS[b]) return ACCUMULATORS[a] == WIDTHS[b]
  const vec = /^(xmm|ymm|zmm|mm|k)\/m(\d*)$/.exec(b)
  if (vec) return a == vec[1] || a == "m" || a == "m" + vec[2]
  return false
}

function subsumes(b, a) {
  return a.length == b.length && a.every((op, k) => within(op, b[k]))
}

// Writes forms as the manuals do: a register and a memory form of the same
// width become one r/m form, and a form that another one covers is dropped.
function merge(forms) {
  let list = forms.map((f) => [...f])
  // Pair a register form with a memory form that differs only there.
  for (const f of [...list]) {
    for (const [k, op] of f.entries()) {
      if (!WIDTHS[op]) continue
      const w = WIDTHS[op]
      const hasMem = list.some((g) => g.length == f.length &&
        g.every((o, n) => (n == k ? o == "m" || o == "m" + w : o == f[n])))
      if (hasMem) list.push(f.map((o, n) => (n == k ? "r/m" + w : o)))
    }
  }
  const keys = [...new Set(list.map((f) => f.join(", ")))]
  list = keys.map((f) => (f ? f.split(", ") : []))
  list = list.filter((a, i) => !list.some((b, j) => j != i && subsumes(b, a) && !subsumes(a, b)))
  return [...new Set(list.map((f) => f.join(", ")))]
    .sort((x, y) => x.split(", ").length - y.split(", ").length || x.length - y.length || x.localeCompare(y))
}

// An immediate the table leaves unsized takes the destination's width, up to
// 32 bits; only mov loads a full 64-bit immediate into a register.
function sizeImmediates(name, ops) {
  return ops.map((op, k) => {
    if (op != "imm") return op
    if (BRANCHES.test(name)) return "label"
    const dest = ops[0]
    const w = WIDTHS[dest] ?? ACCUMULATORS[dest] ?? +(/^r\/m(\d+)$/.exec(dest)?.[1] ?? 0)
    if (k == 0 || !w) return "imm"
    return "imm" + (name == "mov" && WIDTHS[dest] ? w : Math.min(w, 32))
  })
}

// Collapses forms that differ only in the width of their general-purpose
// operands into one: `r/mN, rN  (N = 8, 16, 32, 64)`.
const GP_WIDTH = /^(r|r\/m|m)(8|16|32|64)$/
function collapse(forms) {
  const groups = new Map()
  for (const form of forms) {
    const ops = form ? form.split(", ") : []
    const widths = new Set(ops.map((op) => GP_WIDTH.exec(op)?.[2]).filter(Boolean))
    // Only a form whose sized operands all share one width can be collapsed.
    const key = widths.size == 1
      ? ops.map((op) => op.replace(GP_WIDTH, "$1N")).join(", ")
      : form
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({form, width: widths.size == 1 ? [...widths][0] : null})
  }
  const out = []
  for (const [key, members] of groups) {
    if (members.length == 1) out.push(members[0].form)
    else out.push(`${key}  (N = ${members.map((m) => m.width).sort((a, b) => a - b).join(", ")})`)
  }
  return out
}

function readForms(path) {
  const forms = new Map()
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim() || line.startsWith(";")) continue
    const fields = line.split(/\s+/)
    const name = fields[0].toLowerCase()
    const flags = fields[fields.length - 1]
    if (SKIP.test(flags)) continue
    const raw = fields[1].split(",").map(operand).filter((x) => x !== null)
    // Far pointers, segment overrides and absolute offsets aren't written in a
    // 64-bit program.
    if (raw.some((op) => op == "moffs" || op.includes(":") || op == "reg32na") || /\|far/.test(fields[1])) continue
    const add = (n) => {
      if (!forms.has(n)) forms.set(n, [])
      let ops = sizeImmediates(n, raw)
      if (BRANCHES.test(n)) ops = ops.map((op) => (/^imm\d*$/.test(op) ? "label" : op))
      forms.get(n).push(ops)
    }
    if (name.endsWith("cc")) {
      for (const cc of "o no b nb c nc ae nae z nz e ne be nbe a na s ns p np pe po l nl ge nge le nle g ng".split(" ")) {
        add(name.slice(0, -2) + cc)
      }
    } else add(name)
  }
  return forms
}

function parseDescriptions(text) {
  const out = {}
  for (const line of text.split("\n")) {
    const m = /^([\w]+): (.*?)(?: \| (.*))?$/.exec(line)
    if (m) out[m[1]] = [m[2], m[3] ?? ""]
  }
  return out
}

const known = {...parseDescriptions(GENERAL), ...parseDescriptions(X87), ...conditional()}
const forms = readForms(insnsPath)
const mnemonics = readMnemonics()

// Mnemonics the table files elsewhere or not at all in 64-bit mode.
const ALIASES = {sal: "shl"}
const FIXED = {hlt: [[]], sysret: [[]], prefetchw: [["m8"]]}
for (const [alias, of] of Object.entries(ALIASES)) forms.set(alias, forms.get(of))
for (const [name, f] of Object.entries(FIXED)) if (!forms.has(name)) forms.set(name, f)

const index = {}
const missing = {summary: [], forms: []}
for (const name of mnemonics) {
  let [summary, flags] = known[name] ?? [describeVector(name, known), ""]
  if (!summary) missing.summary.push(name)
  const f = forms.has(name) ? collapse(merge(forms.get(name))) : []
  if (!f.length) missing.forms.push(name)
  // Prefixes have no operand forms of their own in the table.
  index[name] = [summary ?? "", flags ?? "", f.map((x) => x || "(no operands)").join("\n")]
}

mkdirSync(join(root, "src/data"), {recursive: true})
const header = `// Generated by tools/x86-index/build.mjs. Do not edit.
// Operand forms from NASM's x86/insns.dat (BSD-2-Clause, see NOTICE).
// Each entry is [summary, flags changed, operand forms separated by newlines].
`
writeFileSync(join(root, "src/data/x86-64-instructions.js"), header + "export default " + JSON.stringify(index) + "\n")
console.log(`${mnemonics.length} mnemonics`)
console.log(`without a summary (${missing.summary.length}): ${missing.summary.join(" ")}`)
console.log(`without operand forms (${missing.forms.length}): ${missing.forms.join(" ")}`)
