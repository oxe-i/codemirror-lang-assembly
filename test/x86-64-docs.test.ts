import {test} from "node:test"
import assert from "node:assert"
import {EditorState} from "@codemirror/state"
import {CompletionContext, type CompletionResult} from "@codemirror/autocomplete"
import {ensureSyntaxTree} from "@codemirror/language"
import {
  x86_64Assembly,
  x86_64Completion,
  x86_64DocAt,
  registerDoc,
  parseNasmInteger,
  describeInteger,
  loadInstructionIndex,
  DEBUG_MACROS
} from "../dist/index.js"

function stateOf(doc: string): EditorState {
  const s = EditorState.create({doc, extensions: [x86_64Assembly()]})
  ensureSyntaxTree(s, doc.length, 5000)
  return s.update({}).state
}

function complete(doc: string): CompletionResult | null {
  const pos = doc.indexOf("|")
  const s = stateOf(doc.slice(0, pos) + doc.slice(pos + 1))
  return x86_64Completion(new CompletionContext(s, pos, true)) as CompletionResult | null
}

// `|` marks where the pointer rests.
function docAt(doc: string) {
  const pos = doc.indexOf("|")
  const s = stateOf(doc.slice(0, pos) + doc.slice(pos + 1))
  return x86_64DocAt(s, pos, 1).then((found) => (found ? s.sliceDoc(found.from, found.to) : null))
}

test("the instruction index loads through the package's own entry point", async () => {
  const index = await loadInstructionIndex()
  const [effect, note, flags, forms] = index.add
  assert.equal(effect, "dest = dest + src")
  assert.equal(note, "")
  assert.equal(flags, "writes OF SF ZF AF PF CF")
  assert.ok(forms.split("\n").includes("r/mN, rN  (N = 8, 16, 32, 64)"))
  assert.ok(forms.split("\n").includes("r/mN, imm32  (N = 32, 64)"))
  assert.equal(index.jne[3], "label")
  assert.deepEqual(index.ret[3].split("\n"), ["(no operands)", "imm"])
  assert.deepEqual(index.cmova.slice(0, 3), [
    "if CF = 0 and ZF = 0: dest = src",
    "After cmp a, b: moves when a > b (unsigned). A memory source is read even when nothing moves.",
    "reads ZF CF; changes none"
  ])
})

test("x87 and AVX-512 are left out of the index", async () => {
  const index = await loadInstructionIndex()
  for (const name of ["fld", "faddp", "fwait", "kmovw", "vpternlogd", "vmovdqu8"]) assert.ok(!(name in index), name)
  assert.ok(!index.vpaddd[3].includes("zmm"))
})

test("every documented mnemonic has an effect and a flags line", async () => {
  const index = await loadInstructionIndex()
  for (const [name, [effect, , flags]] of Object.entries(index)) {
    assert.ok(effect, name)
    assert.ok(flags, name)
  }
})

test("mnemonics in the completion list carry a documentation panel", () => {
  const options = complete("    mo|")!.options
  assert.ok(options.find((o) => o.label == "mov")!.info)
  assert.ok(!options.find((o) => o.label == "section .text")?.info)
})

test("debug.mac macros are offered once the file includes it", () => {
  const without = complete("section .text\nf:\n    deb|")!.options.map((o) => o.label)
  assert.ok(!without.includes("debugd64"))
  const withIt = complete(`%include "debug.mac"\nsection .text\nf:\n    deb|`)!.options.map((o) => o.label)
  for (const name of ["debugd64", "debugs", "debug_flag", "debugf64_xmm", "debugc"]) assert.ok(withIt.includes(name), name)
  assert.equal(DEBUG_MACROS.size, 31)
})

test("hovers find mnemonics, registers, numbers and characters", async () => {
  assert.equal(await docAt("    m|ov rax, rbx"), "mov")
  assert.equal(await docAt("    mov r|ax, rbx"), "rax")
  assert.equal(await docAt("    mov rax, 0x|41"), "0x41")
  assert.equal(await docAt("    cmp al, '|a'"), "'a'")
  assert.equal(await docAt("    mov rax, rbx ; com|ment"), null)
  assert.equal(await docAt(`%include "debug.mac"\n    debug|d64 rax`), "debugd64")
  assert.equal(await docAt("    notamnemonic| rax"), null)
})

test("registers know their family and calling convention role", () => {
  const edi = registerDoc("edi")!
  assert.match(edi.family, /rdi \/ edi \/ di \/ dil/)
  assert.match(edi.role, /1st integer argument/)
  assert.match(edi.role, /zeroes the upper 32 bits/)
  assert.match(registerDoc("al")!.role, /leaves the other bits/)
  assert.match(registerDoc("r12")!.role, /Callee-saved/)
  assert.match(registerDoc("xmm0")!.role, /return value/)
  assert.equal(registerDoc("msg"), null)
})

test("NASM's integer literals", () => {
  const cases: [string, bigint | null][] = [
    ["42", 42n], ["0x2A", 42n], ["2Ah", 42n], ["0h2a", 42n], ["$0A", 10n],
    ["0b101010", 42n], ["101010b", 42n], ["0y1010", 10n], ["1_000", 1000n],
    ["52o", 42n], ["52q", 42n], ["0o52", 42n], ["0d42", 42n], ["42d", 42n],
    ["1.5", null], ["1e10", null]
  ]
  for (const [text, value] of cases) assert.equal(parseNasmInteger(text), value, text)
})

test("number hovers show the value in each base, signed and as a character", () => {
  assert.deepEqual(describeInteger(65n), ["65 · 0x41 · 0b0100_0001", "ASCII: 'A'"])
  assert.deepEqual(describeInteger(255n), ["255 · 0xFF · 0b1111_1111", "As a signed 8-bit value: -1"])
  assert.match(describeInteger(0xffffffffffffffffn)[1], /signed 64-bit value: -1/)
  assert.equal(describeInteger(10n)[1], "ASCII: newline")
})
