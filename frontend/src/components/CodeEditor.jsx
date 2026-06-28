import { useCallback, useRef } from "react";
import Editor, { loader } from "@monaco-editor/react";
import { FileQuestion } from "lucide-react";
import { useApp } from "../context/AppState.jsx";
import {
  registerSmaliLanguage,
  SMALI_ID,
} from "../editor/smaliLanguage.js";

// Register the custom smali language on the Monaco instance once, before mount.
loader.init().then(registerSmaliLanguage).catch(() => {});

/**
 * Monaco-based code viewer.
 *
 * Registers a NATIVE editor action (not an HTML/React overlay) so the
 * "Explain with DexForge AI" entry shows in Monaco's own right-click context
 * menu. When invoked with a non-empty selection, the selected text is shipped
 * to the AI panel via `explain()`.
 */
export default function CodeEditor() {
  const { activeFile, explain } = useApp();
  const editorRef = useRef(null);

  const handleMount = useCallback((editor, monaco) => {
    editorRef.current = editor;

    // Ensure theme + language are registered even if loader raced.
    registerSmaliLanguage(monaco);
    monaco.editor.setTheme("dexforge-dark");

    // Native context-menu action — Monaco handles positioning/dismissal.
    editor.addAction({
      id: "dexforge.explain-ai",
      label: "Explain with DexForge AI",
      contextMenuGroupId: "navigation",
      contextMenuOrder: 1,
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyE],
      run: (ed) => {
        const sel = ed.getSelection();
        const model = ed.getModel();
        const text = model ? model.getValueInRange(sel) : "";
        if (text && text.trim()) {
          explain({
            code: text,
            language: activeFile?.language,
            file: activeFile?.path,
          });
        } else {
          // No selection — surface a transient hint instead of a no-op.
          ed.trigger(
            "dexforge",
            "editor.action.showHover",
            { text: "Select some code first, then right-click → Explain with DexForge AI." }
          );
        }
      },
    });
  }, [activeFile, explain]);

  if (!activeFile) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <FileQuestion size={40} className="text-dex-muted/50" />
        <div className="text-sm text-dex-muted">
          Select a file from the project tree to view its decompiled source.
        </div>
        <div className="text-xs text-dex-muted/70">
          Tip: select code and right-click →{" "}
          <span className="text-dex-purple">Explain with DexForge AI</span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-dex-bg">
      <Editor
        height="100%"
        theme="dexforge-dark"
        language={activeFile.language || "plaintext"}
        path={activeFile.path} // distinct model per file → per-file undo history
        value={activeFile.content}
        onMount={handleMount}
        loading={<div className="p-4 text-xs text-dex-muted">Loading editor…</div>}
        options={{
          readOnly: true,
          fontSize: 13,
          fontFamily:
            "'JetBrains Mono','Fira Code','Cascadia Code',Consolas,monospace",
          fontLigatures: true,
          minimap: { enabled: true, scale: 1, renderCharacters: false },
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          cursorBlinking: "smooth",
          renderLineHighlight: "all",
          lineNumbers: "on",
          automaticLayout: true,
          tabSize: 4,
          wordWrap: "off",
          fixedOverflowWidgets: true,
          contextmenu: true,
          scrollbar: {
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10,
          },
        }}
      />
    </div>
  );
}

export { SMALI_ID };
