import { useEffect, useRef } from "react";
import { useApp } from "../context/AppState.jsx";

/**
 * Auto-scrolling terminal output fed by the decompile SSE stream.
 * Lines come in as { stream: "stdout"|"stderr", line }.
 */
export default function TerminalLog() {
  const { log } = useApp();
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [log]);

  if (log.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-xs text-dex-muted">
        Output from <span className="mx-1 font-mono text-dex-text">apktool</span> &amp;{" "}
        <span className="mx-1 font-mono text-dex-text">jadx</span> will stream here.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-3 py-2 font-mono text-[12px] leading-relaxed">
      {log.map((entry, i) => {
        const isErr = entry.stream === "stderr";
        const txt = entry.line ?? String(entry);
        return (
          <div
            key={i}
            className={`whitespace-pre-wrap break-words ${
              isErr ? "text-dex-danger" : "text-dex-text/90"
            }`}
          >
            <span className="mr-2 select-none text-dex-muted">
              {String(i + 1).padStart(3, "0")}
            </span>
            {txt}
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
