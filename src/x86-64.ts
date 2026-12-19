import {LanguageSupport} from "@codemirror/language"
import {CompletionSource, snippetCompletion as snip} from "@codemirror/autocomplete"
import {assemblyLanguage} from "./assembly.js"
import {assemblyCompletionSource} from "./complete.js"
import {assemblyLayout} from "./layout.js"
import {MNEMONICS} from "./x86-64-mnemonics.js"
import {debugMacroCompletions, documentInstructions, prefetchInstructionIndex, docTheme, x86_64Hover} from "./x86-64-docs.js"
import {
  DATA_DIRECTIVES,
  DIRECTIVES,
  PREFIXES,
  PREPROCESSOR,
  REGISTERS,
  SECTIONS,
  SIZE_KEYWORDS
} from "./x86-64-vocabulary.js"

/// The assembly language with the `x86` dialect, which reads NASM as written
/// for x86-64.
export const x86_64AssemblyLanguage = assemblyLanguage.configure({dialect: "x86"}, "x86-64-assembly")

/// Snippets for the common shapes of an x86-64 NASM program.
export const snippets = [
  snip("section .text\nglobal ${name}\n${name}:\n\t${}\n\tret", {
    label: "section .text",
    detail: "with a global function",
    type: "keyword"
  }),
  snip("section .data\n${name}: db ${\"text\"}, 0\n${name}_len: equ $ - ${name}", {
    label: "section .data",
    detail: "with a string",
    type: "keyword"
  }),
  snip("section .bss\n${name}: resb ${64}", {
    label: "section .bss",
    detail: "with a buffer",
    type: "keyword"
  }),
  snip("${name}:\n\tpush rbp\n\tmov rbp, rsp\n\t${}\n\tmov rsp, rbp\n\tpop rbp\n\tret", {
    label: "function",
    detail: "with prologue and epilogue",
    type: "keyword"
  }),
  snip("\tmov rcx, ${count}\n.${loop}:\n\t${}\n\tdec rcx\n\tjnz .${loop}", {
    label: "loop",
    detail: "counting down rcx",
    type: "keyword"
  }),
  snip("\tcmp ${rax}, ${0}\n\tj${e} .${label}", {
    label: "cmp",
    detail: "and jump",
    type: "keyword"
  }),
  snip("%ifidn __OUTPUT_FORMAT__,elf64\nsection .note.GNU-stack noalloc noexec nowrite progbits\n%endif", {
    label: "section .note.GNU-stack",
    detail: "marks the stack non-executable",
    type: "keyword"
  }),
  snip("%macro ${name} ${1}\n\t${}\n%endmacro", {
    label: "%macro",
    detail: "block",
    type: "keyword"
  }),
  snip("struc ${name}\n\t.${field}: resq 1\nendstruc", {
    label: "struc",
    detail: "block",
    type: "keyword"
  })
]

const plainCompletion = assemblyCompletionSource({
  mnemonics: MNEMONICS,
  directives: DIRECTIVES,
  preprocessor: PREPROCESSOR,
  registers: REGISTERS,
  sizeKeywords: SIZE_KEYWORDS,
  operandDirectives: [...DATA_DIRECTIVES, "times"],
  sections: SECTIONS,
  prefixes: PREFIXES,
  snippets,
  extraStatements: debugMacroCompletions
})

/// Completion for x86-64 NASM. Where a statement starts it offers the x86-64
/// mnemonics, NASM's directives, the macros declared in the file, the macros
/// of debug.mac once the file includes it, and the snippets. In an operand it
/// offers the registers, the size keywords and the labels and constants
/// declared in the file. A mnemonic's panel shows its summary, operand forms
/// and the flags it changes.
export const x86_64Completion: CompletionSource = (context) => {
  const result = plainCompletion(context)
  if (!result || result instanceof Promise) return result
  return {...result, options: documentInstructions(result.options, MNEMONICS)}
}

/// Folding and indentation for NASM's blocks, and for a function's body under
/// its label.
export const x86_64Layout = assemblyLayout({
  blocks: [
    {open: /^%i?macro$/, close: /^%endmacro$/},
    {open: /^%rep$/, close: /^%endrep$/},
    {open: /^%if/, close: /^%endif$/},
    {open: /^struc$/, close: /^endstruc$/},
    {open: /^istruc$/, close: /^iend$/}
  ],
  sectionBreaks: /^(section|segment|global|extern|default|bits)$/
})

/// x86-64 assembly support for NASM, as used on Exercism's x86-64 Assembly
/// track. Pass `{docs: false}` to leave out the hovers and the documentation
/// in the completion list, and with them the instruction index.
export function x86_64Assembly(config: {docs?: boolean} = {}) {
  const docs = config.docs ?? true
  return new LanguageSupport(x86_64AssemblyLanguage, [
    x86_64AssemblyLanguage.data.of({
      autocomplete: docs ? x86_64Completion : plainCompletion,
      // Typing the colon of a label or the end of a block moves it back to
      // the margin of its block.
      indentOnInput: /^\s*(%end\w*|%else|%elif\w*|endstruc|iend|(%%|\.)?[\w$?@.]+:)$/i
    }),
    x86_64Layout,
    docs ? [x86_64Hover(), prefetchInstructionIndex, docTheme] : []
  ])
}
