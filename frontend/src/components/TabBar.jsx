import { UploadCloud, Code2, X } from "lucide-react";
import { useApp } from "../context/AppState.jsx";
import { detectLanguage } from "../context/AppState.jsx";

/**
 * Center-panel tab switch: a fixed "Upload" tab plus one tab per open file.
 * Clicking a file tab opens that file in the editor.
 */
export default function TabBar() {
  const {
    centerTab,
    setCenterTab,
    openTabs,
    activeFile,
    openFile,
    closeTab,
  } = useApp();

  return (
    <div className="flex items-stretch border-b border-dex-border bg-dex-panel">
      {/* Upload tab */}
      <TabButton
        active={centerTab === "upload"}
        onClick={() => setCenterTab("upload")}
      >
        <UploadCloud size={14} className="text-dex-accent" />
        <span>Upload</span>
      </TabButton>

      {/* Open file tabs */}
      {openTabs.map((t) => {
        const active = centerTab === "editor" && activeFile?.path === t.path;
        return (
          <div
            key={t.path}
            className={`group flex items-center gap-2 border-r border-dex-border px-3 py-2 text-xs transition-colors ${
              active
                ? "bg-dex-bg text-dex-text"
                : "bg-dex-panel text-dex-muted hover:bg-dex-elevated"
            }`}
          >
            <button
              type="button"
              onClick={() => openFile({ ...t, type: "file" })}
              className="flex items-center gap-1.5"
            >
              <Code2
                size={13}
                className={
                  (t.language || detectLanguage(t.path)) === "smali"
                    ? "text-dex-warn"
                    : "text-dex-accent"
                }
              />
              <span className="max-w-[160px] truncate">{shortName(t.path)}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(t.path);
              }}
              className="rounded p-0.5 text-dex-muted opacity-0 transition-opacity hover:bg-dex-elevated hover:text-dex-text group-hover:opacity-100"
              aria-label={`Close ${t.path}`}
            >
              <X size={12} />
            </button>
            {active && (
              <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-dex-accent" />
            )}
          </div>
        );
      })}

      <div className="ml-auto flex items-center px-3 text-[10px] uppercase tracking-wider text-dex-muted">
        {activeFile ? activeFile.language || detectLanguage(activeFile.path) : ""}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 border-r border-dex-border px-3 py-2 text-xs font-medium transition-colors ${
        active
          ? "bg-dex-bg text-dex-text"
          : "bg-dex-panel text-dex-muted hover:bg-dex-elevated hover:text-dex-text"
      }`}
    >
      {children}
    </button>
  );
}

function shortName(path) {
  const parts = path.split("/");
  return parts[parts.length - 1];
}
