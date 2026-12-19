export {assemblyLanguage, assemblyCompletion, assembly, parser} from "./assembly.js"
export {
  x86_64Assembly,
  x86_64AssemblyLanguage,
  x86_64Completion,
  x86_64Layout,
  snippets as x86_64Snippets
} from "./x86-64.js"
export {assemblyCompletionSource} from "./complete.js"
export {assemblyLayout} from "./layout.js"
export {declaredNames, namesInScope} from "./locals.js"
export {
  arm64Assembly,
  arm64AssemblyLanguage,
  arm64Completion,
  arm64Layout,
  snippets as arm64Snippets
} from "./arm64.js"
export {
  mipsAssembly,
  mipsAssemblyLanguage,
  mipsCompletion,
  mipsLayout,
  snippets as mipsSnippets
} from "./mips.js"
export {
  x86_64Hover,
  x86_64DocAt,
  registerDoc,
  parseNasmInteger,
  describeInteger,
  loadInstructionIndex,
  DEBUG_MACROS
} from "./x86-64-docs.js"
