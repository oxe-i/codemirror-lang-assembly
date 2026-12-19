// The flags line of each instruction, from Intel XED's data (xed-flags.json,
// extracted by xed.mjs). Nothing here is written by hand except the mapping
// from NASM's mnemonics to XED's instruction classes, and the prefixes, which
// XED folds into the instructions they prefix.

import {readFileSync} from "node:fs"
import {join, dirname} from "node:path"
import {fileURLToPath} from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
export const XED = JSON.parse(readFileSync(join(here, "xed-flags.json"), "utf8")).flags

// x87 and AVX-512 aren't documented: the track doesn't use them.
const AVX512 = new Set(`
  vmovdqa32 vmovdqa64 vmovdqu8 vmovdqu16 vmovdqu32 vmovdqu64
  vpandd vpandq vpord vporq vpxord vpxorq
  vpcmpb vpcmpub vpcmpd vpcmpud vpcmpq vpcmpuq
  vpcompressd vpexpandd vpternlogd vpternlogq vptestmb vptestmd vptestnmb
  vpconflictd vplzcntd vpopcntd vpopcntb
`.trim().split(/\s+/))
export function EXCLUDED(name) {
  return AVX512.has(name) || /^k[a-z]+[bwdq]$/.test(name) || (/^f/.test(name) && name != "fwait") || name == "fwait"
}

// NASM's condition-code spellings, mapped onto XED's one spelling of each.
const CC = {a: "nbe", ae: "nb", c: "b", nae: "b", nc: "nb", e: "z", ne: "nz", na: "be",
  g: "nle", ge: "nl", nge: "l", ng: "le", pe: "p", po: "np"}

// Mnemonics whose XED class has another name, or that stand for two
// instructions (movsd and cmpsd are both a string and an SSE instruction).
const CLASSES = {
  sal: ["SHL"], pushf: ["PUSHF"], popf: ["POPF"], xlatb: ["XLAT"],
  loopz: ["LOOPE"], loopnz: ["LOOPNE"], sysret: ["SYSRET64"],
  movsd: ["MOVSD_XMM", "MOVSD"], cmpsd: ["CMPSD_XMM", "CMPSD"],
  vmovsd: ["VMOVSD"], vcmpsd: ["VCMPSD"],
  int: ["INT"], int3: ["INT3"], call: ["CALL_NEAR"], ret: ["RET_NEAR"]
}

// Prefixes: what they themselves read. rep only repeats; repe and repne
// also stop on ZF.
const PREFIXES = {rep: {}, lock: {}, repe: {zf: ["tst"]}, repz: {zf: ["tst"]}, repne: {zf: ["tst"]}, repnz: {zf: ["tst"]}}

// Where XED's data disagrees with the Intel SDM, the SDM wins. Each entry
// replaces XED's flags for that class.
//   BLSI: "CF is set if the source is not zero" (XED says cleared).
//   BEXTR: "ZF is updated ... AF, SF, and PF are undefined. All other flags
//   are cleared" (XED leaves CF and OF undefined).
export const OVERRIDES = {
  BLSI: {of: ["0"], sf: ["mod"], zf: ["mod"], af: ["u"], pf: ["u"], cf: ["mod"]},
  BEXTR: {of: ["0"], sf: ["u"], zf: ["mod"], af: ["u"], pf: ["u"], cf: ["0"]}
}
const flagsOf = (c) => OVERRIDES[c] ?? XED[c]

function classes(name) {
  if (CLASSES[name]) return CLASSES[name]
  // cmpeqps and the like are NASM's spellings of cmpps with a predicate.
  const pseudo = /^cmp(eq|lt|le|neq|nlt|nle|unord|ord)(ps|pd|ss|sd)$/.exec(name)
  if (pseudo) return [pseudo[2] == "sd" ? "CMPSD_XMM" : "CMP" + pseudo[2].toUpperCase()]
  const m = /^(j|set|cmov)(n?[a-z]{1,2})$/.exec(name)
  if (m && name != "jmp" && name != "setssbsy") {
    const cc = CC[m[2]] ?? m[2]
    return [(m[1] + cc).toUpperCase()]
  }
  return [name.toUpperCase()]
}

/** XED's flags for a mnemonic, as [label, {flag: actions}] pairs, or null
 * if XED doesn't know it. */
export function flagsFor(name) {
  if (PREFIXES[name]) return [["", PREFIXES[name]]]
  const found = classes(name).filter((c) => XED[c])
  if (!found.length) return null
  // movsd and cmpsd: the second class is the string instruction.
  return found.map((c, i) => [i == 0 ? "" : "string form", flagsOf(c)])
}

const ORDER = ["of", "sf", "zf", "af", "pf", "cf", "df", "if"]
const up = (list) => list.map((f) => f.toUpperCase()).join(" ")

function describeOne(flags) {
  const pick = (test) => ORDER.filter((f) => flags[f] && test(flags[f]))
  const reads = pick((a) => a.includes("tst"))
  const loaded = pick((a) => a.includes("pop") || a.includes("ah"))
  const writes = pick((a) => a.includes("mod"))
  const partly = writes.filter((f) => flags[f].includes("u"))
  const clears = pick((a) => a.includes("0") && !a.includes("mod"))
  const sets = pick((a) => a.includes("1") && !a.includes("mod"))
  const undef = pick((a) => a.includes("u") && !a.includes("mod"))
  const parts = []
  if (reads.length) parts.push(`reads ${up(reads)}`)
  if (loaded.length) parts.push(`loads ${up(loaded)}${flags.cf?.includes("ah") ? " from ah" : " from the stack"}`)
  if (writes.length) parts.push(`writes ${up(writes)}${partly.length ? ` (${up(partly)} undefined in some forms)` : ""}`)
  if (clears.length) parts.push(`clears ${up(clears)}`)
  if (sets.length) parts.push(`sets ${up(sets)}`)
  if (undef.length) parts.push(`leaves ${up(undef)} undefined`)
  if (!parts.length) return "none"
  if (reads.length && parts.length == 1) parts.push("changes none")
  return parts.join("; ")
}

/** The flags line shown to the learner. */
export function describeFlags(pairs) {
  return pairs.map(([label, flags]) => (label ? `${label}: ` : "") + describeOne(flags)).join("\n")
}
