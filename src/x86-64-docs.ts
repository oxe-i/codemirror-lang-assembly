import {EditorState, Extension} from "@codemirror/state"
import {EditorView, ViewPlugin, hoverTooltip} from "@codemirror/view"
import {syntaxTree} from "@codemirror/language"
import {Completion} from "@codemirror/autocomplete"

// ---------------------------------------------------------------------------
// Instructions. The index is about 100 KB (13 KB compressed), so it is not in
// the main bundle: it is its own entry point, imported the first time it is
// needed. A bundler that splits code gives it its own chunk.

/** One mnemonic's documentation: what it does (pseudo-code, one line per
 * step), a note for learners, the flags it reads and writes, and its operand
 * forms. Multi-line fields are separated by newlines. */
export type InstructionEntry = readonly [effect: string, note: string, flags: string, forms: string]

let index: Record<string, InstructionEntry> | null = null
let loading: Promise<Record<string, InstructionEntry>> | null = null

/** Loads the instruction index, once. */
export function loadInstructionIndex(): Promise<Record<string, InstructionEntry>> {
  if (!loading) {
    loading = import("@exercism/codemirror-lang-assembly/x86-64-instructions").then((m) => (index = m.default))
    loading.catch(() => {
      loading = null
    })
  }
  return loading
}

/** The instruction index, if it has loaded. */
export function instructionIndexIfLoaded() {
  return index
}

/** The documentation of an x86-64 mnemonic, once the index is loaded. */
export function instructionDoc(mnemonic: string): Promise<InstructionEntry | null> {
  return loadInstructionIndex().then((idx) => (Object.prototype.hasOwnProperty.call(idx, mnemonic) ? idx[mnemonic] : null))
}

// ---------------------------------------------------------------------------
// Registers: what each one is part of, and its role in the System V calling
// convention, which Linux and macOS use.

interface Family {
  names: readonly string[]
  role: string
}

const GENERAL: Family[] = [
  {names: ["rax", "eax", "ax", "al", "ah"], role: "Return value. Caller-saved. Implicit operand of mul, div, cqo and the string scans; syscall number."},
  {names: ["rbx", "ebx", "bx", "bl", "bh"], role: "Callee-saved: push it before using it and pop it before ret."},
  {names: ["rcx", "ecx", "cx", "cl", "ch"], role: "4th integer argument. Caller-saved. Shift count (cl), and the counter of loop and rep. Clobbered by syscall."},
  {names: ["rdx", "edx", "dx", "dl", "dh"], role: "3rd integer argument, and second return value. Caller-saved. Upper half of mul and div."},
  {names: ["rsi", "esi", "si", "sil"], role: "2nd integer argument. Caller-saved. Source of the string instructions."},
  {names: ["rdi", "edi", "di", "dil"], role: "1st integer argument. Caller-saved. Destination of the string instructions."},
  {names: ["rbp", "ebp", "bp", "bpl"], role: "Callee-saved. Often the frame pointer."},
  {names: ["rsp", "esp", "sp", "spl"], role: "Stack pointer. Must be a multiple of 16 just before a call."},
  {names: ["r8", "r8d", "r8w", "r8b", "r8l"], role: "5th integer argument. Caller-saved."},
  {names: ["r9", "r9d", "r9w", "r9b", "r9l"], role: "6th integer argument. Caller-saved."},
  {names: ["r10", "r10d", "r10w", "r10b", "r10l"], role: "Caller-saved. 4th argument of a syscall."},
  {names: ["r11", "r11d", "r11w", "r11b", "r11l"], role: "Caller-saved. Clobbered by syscall."},
  ...[12, 13, 14, 15].map((n) => ({
    names: [`r${n}`, `r${n}d`, `r${n}w`, `r${n}b`, `r${n}l`],
    role: "Callee-saved: push it before using it and pop it before ret."
  })),
  {names: ["rip", "eip", "ip"], role: "Instruction pointer. Write [rel label] (or use default rel) to address data relative to it."}
]

const SIZE_OF = (name: string, family: Family): string => {
  const i = family.names.indexOf(name)
  if (family.names[0] == "rip") return ["64", "32", "16"][i] + "-bit"
  if (i == 0) return "64-bit"
  if (i == 1) return "32-bit"
  if (i == 2) return "16-bit"
  if (name.endsWith("h")) return "8-bit (bits 8–15)"
  return "8-bit"
}

function writeNote(name: string, family: Family): string {
  const i = family.names.indexOf(name)
  if (i == 0 || family.names[0] == "rip") return ""
  if (i == 1) return `Writing it zeroes the upper 32 bits of ${family.names[0]}.`
  return `Writing it leaves the other bits of ${family.names[0]} unchanged.`
}

export interface RegisterDoc {
  title: string
  family: string
  role: string
}

/** What a hover says about an x86-64 register, or null. */
export function registerDoc(word: string): RegisterDoc | null {
  const name = word.toLowerCase()
  for (const family of GENERAL) {
    if (family.names.includes(name)) {
      const aliases = family.names.filter((n) => !n.endsWith("l") || n == "al" || n == "bl" || n == "cl" || n == "dl" || n == "sil" || n == "dil" || n == "spl" || n == "bpl")
      return {
        title: `${name} · ${SIZE_OF(name, family)}`,
        family: aliases.join(" / "),
        role: [family.role, writeNote(name, family)].filter(Boolean).join(" ")
      }
    }
  }
  let m = /^([xyz])mm(\d+)$/.exec(name)
  if (m && +m[2] < 32) {
    const n = +m[2]
    const size = {x: "128-bit", y: "256-bit", z: "512-bit"}[m[1] as "x" | "y" | "z"]
    let role = n < 8 ? `Argument ${n + 1} of type float or double.` : "Scratch."
    if (n == 0) role = "1st float or double argument, and float or double return value."
    if (n == 1) role = "2nd float or double argument, and second float return value."
    if (n >= 16) role = "AVX-512 only."
    return {
      title: `${name} · ${size}`,
      family: `xmm${n} / ymm${n} / zmm${n}`,
      role: `${role} Caller-saved. A VEX-encoded write to xmm${n} or ymm${n} zeroes the rest of zmm${n}; a legacy SSE write leaves it unchanged.`
    }
  }
  if ((m = /^k([0-7])$/.exec(name))) {
    return {title: `${name} · mask register`, family: "k0 – k7", role: m[1] == "0" ? "AVX-512 mask. k0 as a write mask means no masking." : "AVX-512 mask register. Caller-saved."}
  }
  if ((m = /^st([0-7])?$/.exec(name))) {
    return {title: `${name} · x87 stack register`, family: "st0 – st7", role: "80-bit floating point. st0 is the top of the stack; a long double return value comes back in st0."}
  }
  if ((m = /^mm([0-7])$/.exec(name))) {
    return {title: `${name} · 64-bit MMX`, family: `mm${m[1]} (shares storage with st${m[1]})`, role: "Use emms before going back to x87 code."}
  }
  if (/^(cs|ds|es|ss|fs|gs)$/.test(name)) {
    return {title: `${name} · segment register`, family: "cs ds es ss fs gs", role: name == "fs" || name == "gs" ? "Base for thread-local storage." : "Ignored as a base in 64-bit mode."}
  }
  return null
}

// ---------------------------------------------------------------------------
// Numbers: the value of a literal in decimal, hexadecimal and binary, and as a
// character when it is printable.

/** Parses a NASM integer literal, or returns null for a float or a typo. */
export function parseNasmInteger(text: string): bigint | null {
  let t = text.replace(/_/g, "").toLowerCase()
  let radix = 10
  let m: RegExpExecArray | null
  if ((m = /^(?:0[xh]|\$(?=[0-9]))([0-9a-f]+)$/.exec(t))) (radix = 16), (t = m[1])
  else if ((m = /^([0-9][0-9a-f]*)[hx]$/.exec(t))) (radix = 16), (t = m[1])
  else if ((m = /^0[by]([01]+)$/.exec(t)) || (m = /^([01]+)[by]$/.exec(t))) (radix = 2), (t = m[1])
  else if ((m = /^0[oq]([0-7]+)$/.exec(t)) || (m = /^([0-7]+)[oq]$/.exec(t))) (radix = 8), (t = m[1])
  else if ((m = /^0d([0-9]+)$/.exec(t)) || (m = /^([0-9]+)d$/.exec(t))) t = m[1]
  else if (!/^[0-9]+$/.test(t)) return null
  let value = 0n
  for (const ch of t) value = value * BigInt(radix) + BigInt(parseInt(ch, radix))
  return value
}

/** The value of a NASM character constant such as 'A' or `\n`, packed little
 * endian as NASM does, or null. */
export function parseNasmChars(text: string): bigint | null {
  const quote = text[0]
  if (!(quote == "'" || quote == '"' || quote == "`") || text.length < 3 || text[text.length - 1] != quote) return null
  let body = text.slice(1, -1)
  if (quote == "`") {
    const escapes: Record<string, string> = {n: "\n", t: "\t", r: "\r", "0": "\0", "\\": "\\", "`": "`", "'": "'", '"': '"', a: "\x07", b: "\b", e: "\x1b", f: "\f", v: "\v"}
    body = body.replace(/\\(.)/g, (_, c) => escapes[c] ?? c)
  }
  const bytes = new TextEncoder().encode(body)
  if (bytes.length == 0 || bytes.length > 8) return null
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) | BigInt(bytes[i])
  return value
}

function group(digits: string, every: number): string {
  const out: string[] = []
  for (let end = digits.length; end > 0; end -= every) out.unshift(digits.slice(Math.max(0, end - every), end))
  return out.join("_")
}

const CONTROL: Record<number, string> = {0: "NUL", 9: "tab", 10: "newline", 13: "carriage return", 27: "escape", 32: "space"}

/** The lines a hover shows for an integer value. */
export function describeInteger(value: bigint): string[] {
  const lines: string[] = []
  const bits = value.toString(2)
  const padded = bits.padStart(Math.ceil(bits.length / 8) * 8, "0")
  lines.push(`${value} · 0x${value.toString(16).toUpperCase()} · 0b${group(padded, 4)}`)
  for (const w of [8, 16, 32, 64]) {
    const limit = 1n << BigInt(w)
    if (value < limit) {
      if (value >= limit >> 1n) lines.push(`As a signed ${w}-bit value: ${value - limit}`)
      break
    }
    if (w == 64) lines.push("Too large for 64 bits.")
  }
  if (value < 128n) {
    const n = Number(value)
    const ch = CONTROL[n] ?? (n > 32 && n < 127 ? `'${String.fromCharCode(n)}'` : null)
    if (ch) lines.push(`ASCII: ${ch}`)
  }
  return lines
}

// ---------------------------------------------------------------------------
// debug.mac, the file of debugging macros that the x86-64 track ships with
// every exercise. Its macros are offered once the file includes it.

const DEBUG_TYPES: Record<string, string> = {
  d: "signed integer",
  u: "unsigned integer, in decimal",
  x: "unsigned integer, in hexadecimal",
  f: "floating-point number"
}

/** The documentation of each debug.mac macro. */
export const DEBUG_MACROS: ReadonlyMap<string, {usage: string; doc: string}> = (() => {
  const out = new Map<string, {usage: string; doc: string}>()
  for (const [t, what] of Object.entries(DEBUG_TYPES)) {
    for (const size of t == "f" ? [32, 64] : [8, 16, 32, 64]) {
      out.set(`debug${t}${size}`, {
        usage: `debug${t}${size} operand, ...`,
        doc: `Prints each operand as a ${size}-bit ${what}. Takes registers or memory operands; give memory in brackets, with a size if needed (dword [rdi]).`
      })
      out.set(`debug${t}${size}_xmm`, {
        usage: `debug${t}${size}_xmm operand, ...`,
        doc: `Prints each 128-bit operand as packed ${size}-bit lanes, each a ${what}. Takes XMM registers or memory operands.`
      })
    }
  }
  out.set("debugc", {usage: "debugc operand, ...", doc: "Prints each operand as a character."})
  out.set("debugs", {
    usage: "debugs address, ...",
    doc: "Prints the NUL-terminated string at each address. Pass the address without brackets; a label must be RIP-relative: debugs rel label, or use default rel."
  })
  out.set("debug_flag", {
    usage: "debug_flag condition, ...",
    doc: "Prints true or false for each condition code (as in jcc and setcc): debug_flag ae, z, c prints whether jae, jz and jc would jump."
  })
  return out
})()

const INCLUDES_DEBUG = /^[ \t]*%include[ \t]+["'`]debug\.mac["'`]/im

/** Whether the file includes debug.mac. */
export function includesDebugMac(state: EditorState): boolean {
  return INCLUDES_DEBUG.test(state.doc.toString())
}

/** The debug.mac macros, as completions. */
export function debugMacroCompletions(state: EditorState): readonly Completion[] {
  if (!includesDebugMac(state)) return []
  return [...DEBUG_MACROS].map(([label, {usage, doc}]) => ({
    label,
    type: "function",
    detail: "debug.mac",
    info: () => renderDoc(usage, [doc], "")
  }))
}

// ---------------------------------------------------------------------------
// Rendering, with DOM nodes only: nothing in the index is read as HTML.

export function renderDoc(title: string, paragraphs: readonly string[], forms: string, flags = "", effect = ""): HTMLElement {
  const dom = document.createElement("div")
  dom.className = "cm-asm-doc"
  const head = document.createElement("div")
  head.className = "cm-asm-doc-title"
  head.textContent = title
  dom.append(head)
  for (const text of paragraphs) {
    if (!text) continue
    const p = document.createElement("p")
    p.textContent = text
    dom.append(p)
  }
  if (forms) {
    const pre = document.createElement("pre")
    pre.className = "cm-asm-doc-forms"
    pre.textContent = forms
    dom.append(pre)
  }
  if (effect) {
    const pre = document.createElement("pre")
    pre.className = "cm-asm-doc-effect"
    pre.textContent = effect
    dom.append(pre)
  }
  if (flags) {
    const p = document.createElement("p")
    p.className = "cm-asm-doc-flags"
    const b = document.createElement("strong")
    b.textContent = "Flags: "
    p.append(b, flags)
    dom.append(p)
  }
  return dom
}

export function renderInstruction(mnemonic: string, entry: InstructionEntry): HTMLElement {
  const [effect, note, flags, forms] = entry
  const lines = forms ? forms.split("\n").map((f) => (f == "(no operands)" ? mnemonic : `${mnemonic} ${f}`)) : [mnemonic]
  const dom = renderDoc("", [], lines.join("\n"), "", effect)
  dom.firstChild?.remove()
  if (note) {
    const p = document.createElement("p")
    p.textContent = note
    dom.append(p)
  }
  if (flags) {
    const p = document.createElement("p")
    p.className = "cm-asm-doc-flags"
    const b = document.createElement("strong")
    b.textContent = "Flags: "
    p.append(b, flags)
    dom.append(p)
  }
  return dom
}

/** Adds the documentation panel to the mnemonics in a completion list. */
export function documentInstructions(options: readonly Completion[], mnemonics: ReadonlySet<string>): Completion[] {
  return options.map((option) => {
    if (option.type != "keyword" || !mnemonics.has(option.label)) return option
    let cached = documented.get(option)
    if (!cached) {
      cached = {
        ...option,
        info: () => instructionDoc(option.label).then((entry) => (entry ? renderInstruction(option.label, entry) : null))
      }
      documented.set(option, cached)
    }
    return cached
  })
}
const documented = new WeakMap<Completion, Completion>()

// ---------------------------------------------------------------------------
// Hovers.

/** What the pointer rests on, for a hover: the range and how to show it. */
type Found = {from: number; to: number; dom: () => HTMLElement} | null

export function x86_64DocAt(state: EditorState, pos: number, side: -1 | 1): Promise<Found> {
  const node = syntaxTree(state).resolveInner(pos, side)
  const text = state.sliceDoc(node.from, node.to)
  const at = {from: node.from, to: node.to}
  switch (node.name) {
    case "Mnemonic": {
      const name = text.toLowerCase()
      const debug = DEBUG_MACROS.get(name)
      if (debug && includesDebugMac(state)) {
        return Promise.resolve({...at, dom: () => renderDoc(debug.usage, [debug.doc, "From debug.mac."], "")})
      }
      return instructionDoc(name).then((entry) => (entry ? {...at, dom: () => renderInstruction(name, entry)} : null))
    }
    case "Register": {
      const doc = registerDoc(text)
      return Promise.resolve(doc ? {...at, dom: () => renderDoc(doc.title, [doc.family, doc.role], "")} : null)
    }
    case "Number": {
      const value = parseNasmInteger(text)
      if (value == null) return Promise.resolve(null)
      return Promise.resolve({...at, dom: () => renderDoc(text, describeInteger(value), "")})
    }
    case "Char":
    case "String": {
      // Only short constants in an operand, such as cmp al, 'a'.
      if (!node.parent || node.parent.name != "Operand" || node.parent.parent?.parent?.name != "Instruction") return Promise.resolve(null)
      const value = parseNasmChars(text)
      if (value == null) return Promise.resolve(null)
      return Promise.resolve({...at, dom: () => renderDoc(text, describeInteger(value), "")})
    }
  }
  return Promise.resolve(null)
}

/** Hovers on mnemonics, registers, numbers and character constants. */
export function x86_64Hover(): Extension {
  return [
    hoverTooltip((view, pos, side) =>
      x86_64DocAt(view.state, pos, side).then((found) =>
        found ? {pos: found.from, end: found.to, above: true, create: () => ({dom: found.dom()})} : null
      )
    ),
    docTheme
  ]
}

/** Starts loading the instruction index once the editor gets focus, so that
 * the first completion or hover doesn't wait for it. */
export const prefetchInstructionIndex = ViewPlugin.define((view) => {
  const start = () => {
    if (!index) void loadInstructionIndex().catch(() => {})
  }
  if (view.hasFocus) start()
  else view.dom.addEventListener("focusin", start, {once: true})
  return {}
})

export const docTheme = EditorView.baseTheme({
  ".cm-asm-doc": {
    maxWidth: "36em",
    maxHeight: "22em",
    overflowY: "auto",
    padding: "4px 8px",
    fontSize: "90%",
    lineHeight: "1.4",
    whiteSpace: "normal"
  },
  ".cm-asm-doc-title": {fontFamily: "monospace", fontWeight: "bold", paddingBottom: "2px"},
  ".cm-asm-doc p": {margin: "4px 0"},
  ".cm-asm-doc-forms": {margin: "4px 0", fontFamily: "monospace", fontWeight: "bold", whiteSpace: "pre", maxHeight: "12em", overflowY: "auto"},
  ".cm-asm-doc-effect": {margin: "6px 0", fontFamily: "monospace", whiteSpace: "pre-wrap"},
  ".cm-asm-doc-flags": {whiteSpace: "pre-line"},
  ".cm-completionInfo .cm-asm-doc": {padding: "0", maxHeight: "none"}
})
