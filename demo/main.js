import {EditorView, basicSetup} from "codemirror"
import {Compartment} from "@codemirror/state"
import {indentUnit, syntaxHighlighting, defaultHighlightStyle} from "@codemirror/language"
import {oneDark} from "@codemirror/theme-one-dark"
import {keymap} from "@codemirror/view"
import {indentWithTab} from "@codemirror/commands"
import {x86_64Assembly} from "@exercism/codemirror-lang-assembly"

const $ = (id) => document.getElementById(id)
const store = {
  get(key) {
    try { return localStorage.getItem(key) } catch { return null }
  },
  set(key, value) {
    try { localStorage.setItem(key, value) } catch {}
  }
}

// --- Markdown, enough for the track's instructions. Text goes in as text.
function renderMarkdown(md, into) {
  into.textContent = ""
  const lines = md.replace(/\r/g, "").split("\n")
  let list = null
  const inline = (parent, text) => {
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\b_[^_]+_\b|\[[^\]]+\]\[?[^\]]*\]?(?:\([^)]*\))?)/g
    let last = 0
    for (const m of text.matchAll(re)) {
      parent.append(text.slice(last, m.index))
      const t = m[0]
      let el
      if (t[0] == "`") (el = document.createElement("code")), (el.textContent = t.slice(1, -1))
      else if (t[0] == "*") (el = document.createElement("strong")), (el.textContent = t.slice(2, -2))
      else if (t[0] == "_") (el = document.createElement("em")), (el.textContent = t.slice(1, -1))
      else (el = document.createElement("span")), (el.textContent = /^\[([^\]]+)\]/.exec(t)[1])
      parent.append(el)
      last = m.index + t.length
    }
    parent.append(text.slice(last))
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^```/.test(line)) {
      const pre = document.createElement("pre"), code = document.createElement("code")
      const body = []
      while (++i < lines.length && !/^```/.test(lines[i])) body.push(lines[i])
      code.textContent = body.join("\n")
      pre.append(code), into.append(pre), (list = null)
    } else if (/^\s*\|/.test(line)) {
      const table = document.createElement("table")
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        if (/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) continue
        const tr = table.insertRow()
        for (const c of cells(lines[i])) inline(tr.insertCell(), c)
      }
      i--
      into.append(table), (list = null)
    } else if (/^#{1,4} /.test(line)) {
      const h = document.createElement("h" + Math.min(3, line.indexOf(" ")))
      inline(h, line.replace(/^#+ /, "")), into.append(h), (list = null)
    } else if (/^\s*([-*]|\d+\.) /.test(line)) {
      if (!list) (list = document.createElement(/^\s*\d/.test(line) ? "ol" : "ul")), into.append(list)
      const li = document.createElement("li")
      inline(li, line.replace(/^\s*([-*]|\d+\.) /, "")), list.append(li)
    } else if (/^\[[^\]]+\]:/.test(line) || /^<!--/.test(line)) {
      continue
    } else if (line.trim()) {
      const para = [line]
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#|```|\s*([-*]|\d+\.) |\[[^\]]+\]:)/.test(lines[i + 1])) para.push(lines[++i])
      const p = document.createElement("p")
      inline(p, para.join(" ")), into.append(p), (list = null)
    } else list = null
  }
}

// --- Editor. As on exercism.org: the default highlighting in the light theme,
// One Dark in the dark one, inside the editor page's own colours.
const dark = () => {
  const t = document.documentElement.dataset.theme
  return t ? t == "dark" : matchMedia("(prefers-color-scheme: dark)").matches
}
const highlight = () => (dark() ? oneDark : syntaxHighlighting(defaultHighlightStyle))
const exercismEditor = EditorView.theme({
  "&": {backgroundColor: "var(--bgB)"},
  ".cm-scroller": {fontFamily: '"Source Code Pro", monospace', fontSize: "15px", lineHeight: "1.6"},
  ".cm-gutters": {backgroundColor: "var(--bgB)", borderColor: "var(--border7)"},
  ".cm-lineNumbers .cm-gutterElement": {color: "var(--text7)", minWidth: "3rem", textAlign: "end"},
  ".cm-activeLine, .cm-activeLineGutter": {backgroundColor: "light-dark(#e1ebff88, #302b4288)"},
  ".cm-cursor": {borderLeftColor: "light-dark(#130B43, #F7B000)"},
  "&.cm-focused": {outline: "none"}
})
const theme = new Compartment()
const language = new Compartment()
const view = new EditorView({
  parent: $("editor"),
  extensions: [
    basicSetup,
    keymap.of([indentWithTab]),
    indentUnit.of("    "),
    exercismEditor,
    theme.of(highlight()),
    language.of(x86_64Assembly()),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && current) store.set("x86-demo:" + current.slug, u.state.doc.toString())
    })
  ]
})
window.view = view

const retheme = () => view.dispatch({effects: theme.reconfigure(highlight())})
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", retheme)
new MutationObserver(retheme).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]})

$("docs").addEventListener("change", (e) => {
  view.dispatch({effects: language.reconfigure(x86_64Assembly({docs: e.target.checked}))})
})

// --- Tabs
for (const tab of document.querySelectorAll("[role=tab]")) {
  tab.addEventListener("click", () => {
    for (const t of document.querySelectorAll("[role=tab]")) {
      t.setAttribute("aria-selected", String(t == tab))
      $(t.dataset.pane).hidden = t != tab
    }
  })
}

// --- Exercises
let exercises = []
let current = null

function open(slug) {
  current = exercises.find((e) => e.slug == slug) ?? exercises[0]
  store.set("x86-demo:last", current.slug)
  $("exercise").value = current.slug
  renderMarkdown(current.instructions, $("instructions"))
  $("tests-code").textContent = current.tests
  $("filename").textContent = current.slug.replace(/-/g, "_") + ".asm"
  const code = store.get("x86-demo:" + current.slug) ?? current.stub
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: code}})
  $("results").textContent = ""
  $("summary").textContent = ""
}

$("exercise").addEventListener("change", (e) => open(e.target.value))
$("reset").addEventListener("click", () => {
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: current.stub}})
})

fetch("exercises.json").then((r) => r.json()).then((list) => {
  exercises = list
  for (const kind of ["concept", "practice"]) {
    const group = document.createElement("optgroup")
    group.label = kind == "concept" ? "Learning exercises" : "Practice exercises"
    for (const e of list.filter((x) => x.kind == kind)) group.append(new Option(e.name, e.slug))
    $("exercise").append(group)
  }
  open(store.get("x86-demo:last") ?? "two-fer")
})

// --- Test results, shaped like the website's panel for a v3 runner.
function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

function showResults(r) {
  const box = $("results")
  box.textContent = ""
  $("summary").textContent = ""
  const passed = r.status == "pass"
  const progress = el("div", "progress" + (passed ? " passed" : ""))
  const bar = el("div")
  const count = r.tests.filter((t) => t.status == "pass").length
  bar.style.width = r.tests.length ? `${(100 * count) / r.tests.length}%` : "0"
  progress.append(bar)
  const failed = r.tests.length - count
  const status = el("div", "status" + (passed ? " passed" : ""))
  status.append(el("span", "dot"), el("span", null,
    r.status == "error" ? "An error occurred" : passed ? "All tests passed" : `${failed} test${failed == 1 ? "" : "s"} failed`))
  box.append(progress, status)
  if (r.status == "error") {
    const err = el("div", "error")
    err.append(el("h3", null, "We received the following error when we ran your code:"), el("pre", null, r.message ?? ""))
    box.append(err)
    return
  }
  const list = el("div", "list")
  r.tests.forEach((t, i) => {
    const ok = t.status == "pass"
    const d = el("details", ok ? "pass" : "fail")
    if (!ok && !list.querySelector("details[open]")) d.open = true
    const s = el("summary")
    const st = el("span", "st")
    st.append(el("span", "dot"), el("span", null, ok ? "Passed" : "Failed"))
    const info = el("div")
    info.append(el("div", "idx", `Test ${i + 1}`), el("div", "name", t.name))
    s.append(st, info)
    const ex = el("div", "ex")
    if (t.message) ex.append(el("h3", null, "Test failure"), el("pre", null, t.message))
    if (t.output) ex.append(el("h3", null, "Your output"), el("pre", null, t.output))
    d.append(s, ex)
    list.append(d)
  })
  box.append(list)
  if (r.ms != null) box.append(el("p", "note", `Ran in ${(r.ms / 1000).toFixed(1)} s.`))
}

$("run").addEventListener("click", async () => {
  $("run").disabled = true
  $("summary").textContent = "Running tests…"
  $("results").textContent = ""
  try {
    const res = await fetch("run", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({slug: current.slug, code: view.state.doc.toString()})
    })
    if (!res.ok) throw new Error(await res.text())
    showResults(await res.json())
  } catch {
    $("summary").textContent = "Tests can't run here"
    const note = el("div", "error")
    note.style.paddingTop = "16px"
    note.append(el("h3", null, "This page has no test runner behind it. Run the demo locally to run the real x86-64 test runner on your code:"),
      el("pre", null, "npm run demo -- --track ../x86-64-assembly --runner ../x86-64-assembly-test-runner"))
    $("results").append(note)
  } finally {
    $("run").disabled = false
  }
})

// --- When the instruction index loads, and how big it is.
new PerformanceObserver(() => {
  const e = performance.getEntriesByType("resource").find((x) => x.name.includes("x86-64-instructions"))
  if (!e) return
  const kb = (n) => (n / 1024).toFixed(1) + " KB"
  $("index").textContent = e.encodedBodySize
    ? `Instruction index: ${kb(e.encodedBodySize)} transferred, ${kb(e.decodedBodySize)} unpacked`
    : "Instruction index: loaded"
}).observe({type: "resource", buffered: true})
