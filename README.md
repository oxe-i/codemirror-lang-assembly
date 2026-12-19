# @exercism/codemirror-lang-assembly [![NPM version](https://img.shields.io/npm/v/@exercism/codemirror-lang-assembly.svg)](https://www.npmjs.org/package/@exercism/codemirror-lang-assembly)

[ [**CHANGELOG**](CHANGELOG.md) ]

This package implements assembly language support for the
[CodeMirror](https://codemirror.net/) code editor, using a
[Lezer](https://lezer.codemirror.net/) grammar written for this package.
Exercism uses it in the x86-64 Assembly, ARM64 Assembly and MIPS Assembly
editors on [exercism.org](https://exercism.org).

It is not written for one assembler. It reads 8080, Z80, NASM, FASM, MASM, the
GNU assembler in both its syntaxes, 68000, ARM and AArch64, 6502, MIPS, RISC-V,
PDP-8 and the IBM 360 assemblers, because it is written for the shape all of
them share rather than the vocabulary none of them do.

CodeMirror 6 has never shipped assembly, and no Lezer grammar for it existed
anywhere before this one. What a CodeMirror 6 editor could offer until now was
the CodeMirror 5 stream mode for the GNU assembler, which knows AT&T syntax and
nothing else.

This code is released under an [MIT license](LICENSE).

## Install

```
npm install @exercism/codemirror-lang-assembly
```

## Usage

```javascript
import {EditorView, basicSetup} from "codemirror"
import {assembly} from "@exercism/codemirror-lang-assembly"

const view = new EditorView({
  parent: document.body,
  doc: `	global	main
	section	.text
main:
	push	rbp
	mov	rbp, rsp
	xor	eax, eax
	lea	rdi, [fmt]
	call	printf@PLT	; say it
	leave
	ret

	section	.data
fmt	db	"Hello, World!", 10, 0
`,
  extensions: [basicSetup, assembly()]
})
```

Each Exercism track calls its own entry point:

```javascript
import {EditorView, basicSetup} from "codemirror"
import {x86_64Assembly} from "@exercism/codemirror-lang-assembly"
// or {arm64Assembly} or {mipsAssembly}

new EditorView({
  parent: document.body,
  doc: `section .text\nglobal add\nadd:\n    mov rax, rdi\n    add rax, rsi\n    ret\n`,
  extensions: [basicSetup, x86_64Assembly()]
})
```

## Entry points and completion

The package has four entry points:

- `assembly()` is the support for every assembler, using the shared grammar.
- `x86_64Assembly()` is the support for x86-64 NASM, as used on Exercism's
  x86-64 Assembly track. It offers:
  - Completion of the x86-64 mnemonics where a statement starts, and of NASM's
    directives, the preprocessor words after `%`, and the section names after
    `section`.
  - Completion of the registers and size keywords in an operand.
  - Snippets for `section .text` with a global function, `section .data`,
    `section .bss`, a function with a prologue and epilogue, a loop, a compare
    and jump, `%macro` and `struc`.
  - The names declared in the file: labels, `equ` constants, `%define` and
    `%assign` names, macros, `extern` names and structure fields such as
    `point.x`. A local label such as `.loop` is offered only after the global
    label it belongs to, and a macro's `%%done` label only inside the macro.
  - Folding of `%macro`, `%rep`, `%if`, `struc` and `istruc` blocks, and of a
    function's body under its label.
  - Indentation with labels at the margin and instructions one unit in.
  - Documentation, in the completion list's side panel and in a hover on the
    mnemonic: the operand forms (`r/mN, rN  (N = 8, 16, 32, 64)`), what the
    instruction does as pseudo-code (`if CF = 0 and ZF = 0: dest = src`), a
    note where it helps, and the flags it reads and writes. x87 and AVX-512
    instructions are completed but not documented.
  - Hovers on registers (`edi` is part of `rdi / edi / di / dil`, holds the
    1st integer argument, and writing it zeroes the upper half of `rdi`), on
    numbers and character constants (`0x41` is `65 · 0b0100_0001 · 'A'`).
  - The macros of the track's `debug.mac` (`debugd64`, `debugs`,
    `debug_flag`, ...), with their documentation, once the file has
    `%include "debug.mac"`.

  `x86_64Assembly({docs: false})` leaves the documentation and hovers out.

  The instruction documentation is about 100 KB (12 KB compressed). It is not
  in the main bundle: it is the package's second entry point,
  `@exercism/codemirror-lang-assembly/x86-64-instructions`, imported when the
  editor first gets focus. A bundler that splits code, as esbuild does on the
  Exercism website, gives it a chunk of its own. `tools/x86-index/build.mjs`
  generates it from three sources:
  - the operand forms, from NASM's instruction table (BSD-2-Clause);
  - the flags, from Intel XED's data files (Apache-2.0), extracted by
    `tools/x86-index/xed.mjs` into `xed-flags.json`, and checked against it by
    `test/x86-64-flags.test.ts`, except where XED disagrees with the Intel
    SDM (`OVERRIDES` in `tools/x86-index/flags.mjs`: `blsi`, `bextr`);
  - the pseudo-code and notes, written for this package in
    `tools/x86-index/descriptions.mjs`: by hand for the general-purpose
    instructions, from templates for the families (`jcc`, `cmovcc`,
    `setcc`, packed integer and floating-point arithmetic, FMA).

- `arm64Assembly()` is the support for AArch64 in GNU assembler syntax, as
  used on Exercism's ARM64 Assembly track. It offers:
  - Completion of the AArch64 mnemonics where a statement starts, including
    `b.eq` and the other conditional branches, and of the GNU assembler's
    directives and the section names after `.section`.
  - Completion of the registers, shifts, extensions and condition codes in an
    operand, and of the relocations between colons, as in `:lo12:`.
  - Snippets for `.text` with a global function, `.data`, `.bss`, a function
    with an `stp` and `ldp` prologue and epilogue, a loop, a compare and
    branch, `cbz`, loading an address with `adrp`, and `.macro`.
  - The names declared in the file: labels, `.equ` and `.set` constants,
    `.req` aliases and macros. A numeric label `1:` is offered as `1b` below
    it and as `1f` above it. After `#`, only the constants are offered, and
    after a backslash inside a macro, its parameters.
  - Folding of `.macro`, `.rept`, `.irp` and `.if` blocks, and of a function's
    body under its label.
  - Indentation with labels at the margin and instructions one unit in, and
    `//` for toggling comments.

- `mipsAssembly()` is the support for MIPS32 as MARS assembles it, as used
  on Exercism's MIPS Assembly track. It offers:
  - Completion of the MIPS32 instructions and the MARS pseudo-instructions,
    such as `li`, `la`, `move` and `blt`, where a statement starts, and of
    MARS's directives.
  - Completion of the registers in an operand, by name and by number.
  - Snippets for `.text` with a global function, `.data` with a string, a
    function that saves `$ra` and `$s0` on the stack, a loop, an if and else,
    the syscalls that print a string, print an integer, read an integer and
    exit, and `.macro`.
  - The names declared in the file: labels, `.eqv` constants and macros.
    After `%` inside a macro, its parameters are offered.
  - Folding of `.macro` blocks, and of the lines under a label.
  - Indentation with labels at the margin and instructions one unit in, and
    `#` for toggling comments.

Nothing is offered inside comments and strings, or where a new name is being
written after `%define`, `%macro`, `.equ`, `.eqv` or `.macro`.

The grammar reads `;` as a comment in every dialect. The GNU assembler for
AArch64 reads it as a statement separator, but none of the track's solutions
use it that way.

## Dialects

The shared grammar reads every assembler. The package also has dialects. A
dialect gives the tokenizer one instruction set's registers and directives
in place of the shared lists. The first dialect is `x86`, which reads NASM as
written for x86-64:

- `x` and `a` are names, because x86 has no registers with those names.
- `.loop` is always a local label, and `loop .zero` is an instruction.
- `mov qword [x], 1` is an instruction. The shared grammar also reads this
  correctly.
- `%1` is a macro parameter (`MacroParameter`), and `%%done:` is a label.
- `rep movsb` and `lock xadd` are one mnemonic each.
- `db` after `times` or `at` is a directive.

The second dialect is `arm64`, which reads the GNU assembler as written for
AArch64:

- The registers are `x0` to `x30`, `w0` to `w30`, `sp`, `xzr`, `lr`, the
  floating point and vector registers, and the SVE registers. A vector
  register keeps its arrangement, so `v0.16b` is one register. `a` and `x` are
  names.
- Every directive starts with a dot, and `.loop` without a colon is a label.
- `count .req x19` names `count`.
- `lsl`, `uxtw` and the relocations in `:lo12:msg` are operand keywords.
- A condition code such as `eq` is a keyword when it ends the line, as in
  `csel x0, x1, x2, eq`. Anywhere else it is a name, so `hi` can still be an
  alias in `ldr x0, [hi]`.
- `1b` and `1f` refer to the numeric label `1:`.

The third dialect is `mips`, which reads MIPS32 as MARS assembles it. MARS
is the simulator that runs the MIPS track's tests.

- Every register has a `$` in front: `$t0`, `$a0`, `$zero`, `$31` and
  `$f12`. `$a0` is a register, never a hexadecimal number, and a word without
  a `$`, such as `sp`, is a name.
- `#` always opens a comment, so `#note` with no space after it is one too.
- `%count` is a macro parameter, as in `.macro incr(%count)`, and
  `.end_macro` closes the macro.

In the shared grammar and every dialect, `#:lo12:msg`, `#~32` and a gas
macro's `#\offset` are immediates, and `.copy_\name:` is one label.

## Coverage

Measured against the 1966 assembly snippets of the language-guessing corpus
behind CodinCod, which are drawn from Rosetta Code and carry every assembler
listed above: **97.81% parse with no error node, and 100% of their
non-whitespace characters come back with a highlight tag**. The stream mode this
replaces there tagged 30.39% of the same corpus.

The tag matters as much as the tree. A grammar that parses a file and leaves
half of it black has failed at the only job a highlighter has, and one that
colours everything by reading the file as one long string has failed at the
other. Both numbers are in `test/corpus.ts`, which takes the path to your own
directory of assembly files.

Of the files that do not parse cleanly, most are IBM 360 listings, where the
commentary on a line is written in the operand field with nothing in front of it
and only the column it starts in says where the operands stopped. A few are not
assembly at all: the corpus files them under assembly because a Rosetta Code
page did.

## The shape every assembler agrees on

    label:   mnemonic   operand, operand    ; comment

That is the whole grammar. Everything an assembler argues about sits inside
those four slots, and a grammar written for one assembler is wrong about the
next one, so this one is written for none of them and reads the slots.

The tree says less than a language grammar's would. There is no addressing-mode
node, because two assemblers spell the same mode differently and a third gives
that spelling to another mode. An operand is a run of atoms, and what the atoms
mean is the assembler's business. What the tree does say is which slot every
character stands in, which is what a highlighter needs and what an assembler
programmer reads.

## What a tokenizer has to settle

Four things cannot be written down as a grammar, and they are the whole of
`tokens.ts`.

**The first word of a line is not the first word of a statement.** `main:` is a
label, `mov` is a mnemonic and `.text` is a directive, and all three are a word
at the start of a line. A colon settles it when there is one. When there is
none, the word behind it does: `bdos equ 5h` declares `bdos`, because `equ` can
only follow a name, and `push a` does not, because `a` cannot. That one
lookahead is what reads FASM's `message db 'x'` and MASM's `msg BYTE "x"` and
the CP/M assembler's `wboot equ 0` without being told which assembler wrote
them. The size words are the exception it has to know about, because
`mov byte ptr [x], 1` writes one of them where a declaration would: the `ptr`
behind it says the line is an instruction after all.

**A word means one thing in a statement and another in an operand.** `byte` is a
directive that reserves one and a size that qualifies one. `a` is a
mnemonic-shaped word and it is the accumulator. The parser knows which slot it
is standing in, so the tokenizer asks it rather than guessing, and hands back a
different token for each. That is also what separates `%macro`, which opens a
statement, from `%eax`, which is a register.

**A sigil is not a sigil.** `$` is hexadecimal to a 6502 assembler, an immediate
to gas, a register prefix to a MIPS one and the current address to NASM. `%` is
a register, a binary literal, a remainder or a preprocessor word. `#` prefixes
an immediate or opens a comment. The character behind the sigil and the slot it
stands in decide which, and no token rule can see either. Hexadecimal wins the
one real tie: `$a0` is a MIPS register and a 6502 address, and an assembler that
prefixes its addresses writes far more of them than one that prefixes its
registers writes registers.

**A comment character is also an operator.** `#` opens a comment when a space
follows and prefixes an immediate when a digit does; `@` opens one when a space
follows and joins a symbol to its relocation when it does not. Both of those are
decided by the character behind them. `*` and `/` are decided by where they
stand: each opens a comment in column one, to the 68000 assemblers and to the
PDP-8's, and multiplies or divides everywhere else.

Lezer's own tokenizer runs before an external one and settles a token wherever
it can, so `*`, `/` and `%` are missing from the operator token rule on purpose.
Left there, they would never reach the tokenizer that has to decide what they
are.

## What the tree does not say

**A register is a list, and the list is shared.** A register is spelt like any
other word, and only the assembler reading it knows that `d0` names one and
`msg` does not, so this package carries the registers of every instruction set
it has been measured against and strips the prefix before the lookup. `%eax`,
`$t0` and `eax` all land on the same entry, which is what lets one grammar read
an assembler that insists on a prefix and one that forbids it. The cost is a
label named `a` or `x` read as a register, which is the trade every assembly
highlighter makes.

**A mnemonic is not in a list.** There is no opcode table here and there will
not be one. A mnemonic is the first word of a statement; that is what makes it a
mnemonic, and it is why an instruction set nobody has heard of reads as well as
x86 does.

**A bracket does not span a line.** Assembly has no expression that runs past
the newline, so a `(` left open ends at the line rather than swallowing the rest
of the file. The same goes for a quote: an unterminated literal ends where the
line does, because a lone apostrophe standing for a character is ordinary in
half these assemblers.

**A column is not counted.** The IBM assemblers put the commentary of a line in
the operand field with no marker in front of it, and only the column it starts
in says the operands have stopped. Reading that would mean counting columns,
which would be wrong for every other assembler on the list, so those comments
are read as operands.

## Prior art

There was no Lezer grammar to be compatible with, so this one is not compatible
with anything. Two things were read while writing it:
[`@defasm/codemirror`](https://github.com/NewDefectus/defasm), which highlights
x86-64 in gas syntax by assembling it, and
[`tree-sitter-asm`](https://github.com/RubixDev/tree-sitter-asm), whose generic
grammar makes the same bet this one does: that the shape is worth more than the
vocabulary.

## Adding another instruction set

The line structure lives in `src/assembly.grammar` and `src/tokens.ts`, and
knows no instruction set. Each instruction set has its own files, such as these
for x86-64 (ARM64 and MIPS have the same three, named `arm64-*` and `mips-*`):

- `src/x86-64-vocabulary.ts` lists the registers, directives and size keywords
  that the tokenizer reads, as a `Vocabulary`.
- `src/x86-64-mnemonics.ts` lists the mnemonics offered by completion.
- `src/x86-64.ts` builds the language, the completion and the snippets.

To add another one, such as RISC-V:

1. Name a dialect in `@dialects` in the grammar, and declare its
   `Dialect_<name>` term in `src/parser.terms.d.ts`.
2. Write its vocabulary, and list it in `src/dialects.ts`. `src/vocabulary.ts`
   describes each field. The optional fields cover a register suffix such as
   ARM64's `.16b`, keywords that only count at the end of a line, gas's
   `1b` and `1f`, registers written with a `$`, `#` as a comment and
   `%name` macro parameters.
3. Build its entry point from `assemblyCompletionSource` (in `src/complete.ts`)
   and `assemblyLayout` (in `src/layout.ts`). Both take the instruction set's
   own words. For a GNU assembler dialect, pass `labels: "gas"` to both, and
   the comment markers to the layout as `lineComments`.
4. Export it from `src/index.ts`, and add a test file in `test/`.

## Trying it in an Exercism-like editor

`demo/` is a page shaped like the exercise editor on exercism.org: the
instructions and tests on the left, the editor on the right, and a Run Tests
button that runs the x86-64 track's real test runner on the code and shows
its results. It needs checkouts of
[the track](https://github.com/exercism/x86-64-assembly) and
[its test runner](https://github.com/exercism/x86-64-assembly-test-runner):

```
npm run demo -- --track ../x86-64-assembly --runner ../x86-64-assembly-test-runner
```

The runner needs nasm, gcc, make and python3. Pass `--docker` in place of
`--runner` to run the runner's Docker image instead, with no network. The
page opens on http://localhost:8080/ (`--port` to change it), keeps each
exercise's code in the browser, and shows how large the instruction index
was when it loaded. Tests that run longer than 20 seconds are stopped.

## Building and testing

```
npm install   # installs the dependencies and builds the package into dist/
npm run build # regenerates the parser, then rebuilds the package
npm test      # builds the package, then runs the tests
```

## Contributing

Please read about how to [contribute to Exercism](https://exercism.org/docs/building).
Be sure to read the Exercism [Code of Conduct](https://exercism.org/docs/using/legal/code-of-conduct).
