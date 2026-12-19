## Unreleased

`x86_64Assembly()` documents what it completes. Mnemonics show a summary,
their operand forms and the flags they change, in the completion panel and in
a hover. Registers, numbers and character constants have hovers too. The
macros of `debug.mac` are offered once the file includes it. The instruction
documentation loads on its own, the first time the editor gets focus.

## 1.0.1

The README is restructured. This release is the first published from GitHub Actions, with npm provenance.

## 1.0.0

This is Exercism's first release of the package, published as
`@exercism/codemirror-lang-assembly`. It adds `x86`, `arm64` and `mips` dialects
of the grammar, each with completion, folding and indentation for its
instruction set.

## 0.2.0 (2026-08-13)

Two things, and between them they were most of what this grammar could not read.

**A brace may hold lines.** bass and armips write `scope AA {` and `if cond {`
with the statements underneath and the closing brace on a line of its own, where
every other assembler's brace holds operands: a register list to ARM, a mask to
AVX. The two are the same character and only what follows says which, so a brace
that ends its own line opens the block and one with operands behind it is the
list it always was. That decision sits in the tokenizer, which meant taking the
brace out of the built-in token set: Lezer's own tokenizer runs first and
settles what it can, which is why the star and the slash were already left out.

**A DOS file ends at a Ctrl-Z.** The bytes behind it are not part of the file,
which every assembler of that era knew and which the published source of MS-DOS
still relies on. 154 files in the corpus carry one.

Over 11155 published files of assembly, 88.61% parsed with no error node before
this release and 95.19% do. Error nodes fall from 29349 to 11327.

What is left is a parenthesised group written across several lines, which the
RISC-V test macros do; Merlin's `]name`, the Apple II assembler's local label;
and objdump listings with the C source interleaved, which is a corpus problem
and not a grammar one.

## 0.1.1 (2026-08-06)

The repository link, which npm renders as a link and a browser cannot follow
with `git+` in front of it.

## 0.1.0 (2026-07-31)

### First release

Assembly language support: a Lezer grammar covering the shape every assembler
shares, plus highlighting, folding and completion for directives, operand widths
and registers.

CodeMirror 6 has never shipped assembly, and no Lezer grammar for it existed
anywhere, so there was nothing to be compatible with. What an editor could
offer until now was the CodeMirror 5 stream mode for the GNU assembler, which
knows AT&T syntax and nothing else.

The grammar was developed against the 1966 assembly snippets of the
language-guessing corpus behind codincod.com, which carry 8080, Z80, NASM,
FASM, MASM, gas in both syntaxes, 68000, ARM, 6502, MIPS, PDP-8 and the IBM 360
assemblers. 97.81% of them parse with no error node, and 100% of their
non-whitespace characters come back with a highlight tag, against the 30.39%
the stream mode tagged.
