import {syntaxTree} from "@codemirror/language"
import {EditorState} from "@codemirror/state"
import {Completion, CompletionContext, CompletionResult, CompletionSource} from "@codemirror/autocomplete"
import {LabelStyle, namesInScope} from "./locals.js"

/** The words one instruction set offers, for `assemblyCompletionSource`. */
export interface CompletionVocabulary {
  /** Instructions, offered where a statement starts. */
  mnemonics: Iterable<string>
  /** Directives that open a statement, such as `section` and `global`. */
  directives: Iterable<string>
  /** Preprocessor words, such as `%define`, offered after a `%`. */
  preprocessor?: Iterable<string>
  registers: Iterable<string>
  /** Words that qualify an operand, such as `qword` and `rel`. */
  sizeKeywords?: Iterable<string>
  /** Directives that can stand inside an operand, such as `db` after `times`. */
  operandDirectives?: Iterable<string>
  /** Section names, offered after `section` and `segment`. */
  sections?: Iterable<string>
  /** Instruction prefixes such as `rep`, after which another mnemonic follows. */
  prefixes?: Iterable<string>
  /** Relocation operators, offered between colons: `:lo12:`. */
  relocations?: Iterable<string>
  /** Snippets, offered where a statement starts. */
  snippets?: readonly Completion[]
  /** More words offered where a statement starts, that depend on the file,
   * such as the macros of a file it includes. */
  extraStatements?: (state: EditorState) => readonly Completion[]
  /** How the assembler scopes labels. The default is `"nasm"`. */
  labels?: LabelStyle
}

const DONT_COMPLETE_IN = new Set([
  "LineComment",
  "BlockComment",
  "StatementComment",
  "String",
  "Char",
  "RawString",
  "EndMarker"
])

const WORD = /[%$.\w?@]*$/

// The text in front of the word on its line, when the word starts a statement:
// nothing, or labels such as `main:` and `.loop:`.
const STATEMENT_START = /^\s*((%%|\.\.@|\.)?[\w$?@.]+::?\s*)*$/

// A statement whose next word is a new name, which completion can't know.
const NAMES_SOMETHING = /^\s*(%[ix]?(define|xdefine|assign|macro|imacro|undef|deftok|defstr|strlen)|struc|\.macro|\.set|\.equ|\.eqv)\s+$/i

function options(words: Iterable<string>, type: string): Completion[] {
  return [...words].map((label) => ({label, type}))
}

/**
 * A completion source for one instruction set. Where a statement starts, it
 * offers the mnemonics, directives, macros declared in the file and snippets.
 * After `%` it offers the preprocessor words. In an operand it offers the
 * registers, size keywords, and the labels and constants in scope. Local labels
 * such as `.loop` are offered only after the global label they belong to.
 * Nothing is offered in comments and strings, or where a new name is being
 * written.
 */
export function assemblyCompletionSource(vocabulary: CompletionVocabulary): CompletionSource {
  const statement = [
    ...options(vocabulary.mnemonics, "keyword"),
    ...options(vocabulary.directives, "keyword"),
    ...(vocabulary.snippets ?? [])
  ]
  const mnemonics = options(vocabulary.mnemonics, "keyword")
  const preprocessor = options(vocabulary.preprocessor ?? [], "keyword")
  const operand = [
    ...options(vocabulary.registers, "variable"),
    ...options(vocabulary.sizeKeywords ?? [], "type"),
    ...options(vocabulary.operandDirectives ?? [], "keyword")
  ]
  const sections = options(vocabulary.sections ?? [], "namespace")
  const relocations = options(vocabulary.relocations ?? [], "type")
  const style = vocabulary.labels ?? "nasm"
  const prefixes = [...(vocabulary.prefixes ?? [])]
  const afterPrefix = prefixes.length
    ? new RegExp(`^\\s*((%%|\\.)?[\\w$?@.]+:\\s*)*(${prefixes.join("|")})\\s+$`, "i")
    : null

  return (context: CompletionContext): CompletionResult | null => {
    const {state, pos} = context
    const tree = syntaxTree(state)
    const inner = tree.resolveInner(pos, -1)
    for (let node: typeof inner | null = inner; node; node = node.parent) {
      if (DONT_COMPLETE_IN.has(node.name)) return null
    }

    const word = context.matchBefore(WORD)
    if (!word || (word.from == word.to && !context.explicit)) return null

    const line = state.doc.lineAt(pos)
    const before = line.text.slice(0, word.from - line.from)
    if (NAMES_SOMETHING.test(before)) return null

    const result = (list: Completion[]): CompletionResult => ({
      from: word.from,
      options: list,
      validFor: /^[%$.\w?@]*$/
    })

    if (/(^|\s)\.?(section|segment)\s+$/i.test(before)) return result(sections)
    if (afterPrefix?.test(before)) return result(mnemonics)
    if (relocations.length && /(^|[\s,#]):$/.test(before)) return result(relocations)

    const names = namesInScope(tree, state.doc, pos, style)

    const parameters = names
      .filter((name) => name.macroParameter)
      .map((name) => ({label: name.name, type: name.type}))
    // A gas macro writes its parameters as `\name`.
    if (before.endsWith("\\")) return result(parameters)

    if (STATEMENT_START.test(before)) {
      if (word.text.startsWith("%") && !word.text.startsWith("%%")) return result(preprocessor)
      const macros = names
        .filter((name) => name.type == "macro")
        .map((name) => ({label: name.name, type: "function"}))
      const extra = vocabulary.extraStatements?.(state) ?? []
      return result([...statement, ...macros, ...extra])
    }

    const declared = names
      .filter((name) => name.type != "macro" && !name.macroParameter)
      .map((name) => ({label: name.name, type: name.type}))
    // MARS writes a macro's parameters as `%name`.
    if (word.text.startsWith("%") && parameters.some((name) => name.label.startsWith("%"))) {
      return result(parameters.filter((name) => name.label.startsWith("%")))
    }
    // An immediate such as `#SIZE` can only be a number or a constant.
    if (before.endsWith("#")) return result(declared.filter((name) => name.type == "constant"))
    return result([...operand, ...declared])
  }
}
