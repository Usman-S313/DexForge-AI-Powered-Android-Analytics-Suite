import { useMemo, useState } from "react";
import {
  Boxes,
  Search,
  FolderTree,
  ChevronDown,
  History,
  Trash2,
  FolderOpen,
} from "lucide-react";
import { useApp } from "../context/AppState.jsx";
import FileTree from "./FileTree.jsx";

/**
 * Left sidebar: project file-tree view for the decompiled APK.
 * Includes session resume, search filter, and recent sessions list.
 */
export default function Sidebar() {
  const {
    tree,
    session,
    activeFile,
    openFile,
    recentSessions,
    resumeSession,
    removeSession,
    useMock,
  } = useApp();
  const [query, setQuery] = useState("");
  const [showSessions, setShowSessions] = useState(false);

  const filtered = useMemo(() => filterTree(tree, query.trim().toLowerCase()), [
    tree,
    query,
  ]);

  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col border-r border-dex-border bg-dex-panel">
      <div className="flex items-center gap-2 border-b border-dex-border px-3 py-3">
        <div className="grid h-7 w-7 place-items-center rounded-md bg-dex-bg ring-1 ring-dex-border">
          <Boxes size={16} className="text-dex-accent" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight text-dex-text">
            DexForge
          </div>
          <div className="text-[10px] uppercase tracking-wider text-dex-muted">
            Code Analytics
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-3 pb-1 pt-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-dex-muted">
          <FolderTree size={13} />
          Project
        </div>
        {!useMock && recentSessions.length > 0 && (
          <button
            type="button"
            onClick={() => setShowSessions((v) => !v)}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-dex-muted hover:bg-dex-elevated hover:text-dex-text"
            title="Recent sessions"
          >
            <History size={12} />
            {recentSessions.length}
          </button>
        )}
      </div>

      <div className="px-3 pb-2">
        <div className="truncate rounded bg-dex-bg/60 px-2 py-1.5 font-mono text-[11px] text-dex-muted ring-1 ring-dex-border">
          {session ? `session · ${session}` : "no project loaded"}
        </div>
      </div>

      {showSessions && !useMock && (
        <div className="mx-3 mb-2 max-h-36 overflow-y-auto rounded-md border border-dex-border bg-dex-bg/40">
          {recentSessions.map((s) => (
            <div
              key={s.session}
              className={`flex items-center gap-1 border-b border-dex-border/50 px-2 py-1.5 last:border-0 ${
                session === s.session ? "bg-dex-accent/10" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  resumeSession(s.session);
                  setShowSessions(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] text-dex-text hover:text-dex-accent"
              >
                <FolderOpen size={12} className="shrink-0 text-dex-accent" />
                <span className="truncate font-mono">{s.session}</span>
              </button>
              <button
                type="button"
                onClick={() => removeSession(s.session)}
                className="shrink-0 rounded p-0.5 text-dex-muted hover:bg-dex-danger/20 hover:text-dex-danger"
                title="Delete session"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="px-3 pb-2">
        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-dex-muted"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter files…"
            className="w-full rounded-md bg-dex-bg py-1.5 pl-7 pr-2 text-xs text-dex-text outline-none ring-1 ring-dex-border placeholder:text-dex-muted focus:ring-dex-accent/60"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {tree.length === 0 ? (
          <EmptyState />
        ) : filtered.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-dex-muted">
            No files match “{query}”.
          </div>
        ) : (
          <FileTree
            nodes={filtered}
            activePath={activeFile?.path}
            onSelect={openFile}
          />
        )}
      </div>

      <div className="border-t border-dex-border px-3 py-2">
        <div className="flex items-center gap-1.5 text-[10px] text-dex-muted">
          <ChevronDown size={11} />
          Tip: right-click code → “Explain with DexForge AI”
        </div>
      </div>
    </aside>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <FolderTree size={28} className="mb-2 text-dex-muted/60" />
      <p className="text-xs text-dex-muted">
        Drop an <span className="font-mono text-dex-text">.apk</span> in the
        center panel to decompile it.
      </p>
    </div>
  );
}

function filterTree(nodes, q) {
  if (!q) return nodes;
  const out = [];
  for (const n of nodes) {
    if (n.type === "dir") {
      const kids = filterTree(n.children || [], q);
      if (kids.length) out.push({ ...n, children: kids });
    } else if (
      n.name.toLowerCase().includes(q) ||
      n.path.toLowerCase().includes(q)
    ) {
      out.push(n);
    }
  }
  return out;
}
