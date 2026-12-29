// CodeMirror 6 from jsdelivr. The bare names below resolve through the import map
// in index.html, which pins exactly one copy of every CodeMirror package.
// If the CDN import fails, fall back to a plain <textarea> so the page still works.
let cmPromise = null;

function loadCodeMirror() {
  if (!cmPromise) {
    cmPromise = Promise.all([
      import("codemirror"),
      import("@codemirror/lang-python"),
      import("@codemirror/view"),
      import("@codemirror/commands"),
      import("@codemirror/theme-one-dark"), // the site is dark-only
      import("@codemirror/state"),
    ]).then(([cm, py, view, commands, dark, state]) => ({ cm, py, view, commands, EditorState: state.EditorState, theme: dark ? [dark.oneDark] : [] }));
  }
  return cmPromise;
}

export async function createEditor(parent, initial, onChange, onRun) {
  try {
    const { cm, py, view, commands, EditorState, theme } = await loadCodeMirror();
    const extensions = [
      // Before basicSetup, whose own Mod-Enter adds a blank line.
      view.keymap.of([
        { key: "Mod-Enter", run: () => (onRun(), true) },
        commands.indentWithTab,
      ]),
      cm.basicSetup,
      py.python(),
      theme,
      cm.EditorView.updateListener.of((u) => {
        if (u.docChanged) onChange(u.state.doc.toString());
      }),
    ];
    const editor = new cm.EditorView({ doc: initial, parent, extensions });
    return {
      getValue: () => editor.state.doc.toString(),
      setValue: (text) => editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } }),
      // Show a different file: undo must not reach back into the previous one.
      open: (text) => editor.setState(EditorState.create({ doc: text, extensions })),
      focus: () => editor.focus(),
    };
  } catch (err) {
    console.warn("CodeMirror failed to load; using a plain text box", err);
    const ta = document.createElement("textarea");
    ta.className = "fallback-editor";
    ta.spellcheck = false;
    ta.value = initial;
    ta.rows = Math.max(6, initial.split("\n").length + 2);
    ta.addEventListener("input", () => onChange(ta.value));
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end");
        onChange(ta.value);
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onRun();
      }
    });
    parent.appendChild(ta);
    return { getValue: () => ta.value, setValue: (t) => (ta.value = t), open: (t) => (ta.value = t), focus: () => ta.focus() };
  }
}
