// Checks the instruction index against Intel XED's flag data
// (tools/x86-index/xed-flags.json): every flags line is what XED says, and
// every flag an effect line tests is one XED says the instruction reads.
// A few classes use the Intel SDM instead (OVERRIDES in flags.mjs).
import {test} from "node:test"
import assert from "node:assert"
import {loadInstructionIndex} from "../dist/index.js"
// @ts-ignore: plain JavaScript, used only by the build and this test.
import {flagsFor, describeFlags, EXCLUDED} from "../tools/x86-index/flags.mjs"

test("every flags line matches XED", async () => {
  const index = await loadInstructionIndex()
  for (const [name, [, , flags]] of Object.entries(index)) {
    const xed = flagsFor(name)
    assert.ok(xed, `XED knows ${name}`)
    assert.equal(flags, describeFlags(xed), name)
  }
})

test("the flags an effect tests are flags XED says the instruction reads", async () => {
  const index = await loadInstructionIndex()
  let checked = 0
  for (const [name, [effect]] of Object.entries(index)) {
    // The conditions: what follows `if` or `while`, up to the colon, and the
    // `(...) ?` of setcc.
    const conditions = [...effect.matchAll(/\b(?:if|while) ([^:\n]+)|\(([^()]*)\) \?/g)].map((m) => m[1] ?? m[2]).join(" ")
    const tested = [...conditions.matchAll(/\b(OF|SF|ZF|AF|PF|CF|DF)\b/g)].map((m) => m[1])
    if (!tested.length) continue
    const reads = new Set(flagsFor(name).flatMap(([, f]: [string, Record<string, string[]>]) =>
      Object.entries(f).filter(([, a]) => a.includes("tst")).map(([k]) => k.toUpperCase())))
    for (const flag of tested) assert.ok(reads.has(flag), `${name} tests ${flag}`)
    checked++
  }
  assert.ok(checked > 90, `checked ${checked} conditional instructions`)
})

test("instructions that only test the flags say they change none", async () => {
  const index = await loadInstructionIndex()
  for (const name of ["jnz", "cmovge", "setb", "jrcxz"]) assert.match(index[name][2], /changes none|^none$/, name)
  assert.equal(index.inc[2], "writes OF SF ZF AF PF")
  assert.ok(EXCLUDED("fadd") && EXCLUDED("kmovw") && !EXCLUDED("add"))
})

test("the SDM's flags win where XED disagrees", async () => {
  const index = await loadInstructionIndex()
  assert.equal(index.blsi[2], "writes SF ZF CF; clears OF; leaves AF PF undefined")
  assert.equal(index.bextr[2], "writes ZF; clears OF CF; leaves SF AF PF undefined")
})
