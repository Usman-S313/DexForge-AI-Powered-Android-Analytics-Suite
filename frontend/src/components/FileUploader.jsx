import { useRef, useState } from "react";
import { UploadCloud, FileArchive, Sparkles, Terminal } from "lucide-react";
import { useApp } from "../context/AppState.jsx";
import TerminalLog from "./TerminalLog.jsx";

const LOG_CAP = 2000;

/**
 * Drag & drop zone for .apk files plus the live decompile terminal log.
 * Uploads the APK to the backend, then streams parallel apktool + jadx output.
 */
export default function FileUploader() {
  const { decompile, decompiling, log, useMock, session } = useApp();
  const [dragging, setDragging] = useState(false);
  const [pickedName, setPickedName] = useState(null);
  const inputRef = useRef(null);

  const handleFiles = (files) => {
    const file = Array.from(files || []).find((f) =>
      f.name.toLowerCase().endsWith(".apk")
    );
    if (!file) return;
    setPickedName(file.name);
    decompile(file);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging
            ? "border-dex-accent bg-dex-accent/10"
            : "border-dex-border bg-dex-bg/40 hover:border-dex-accent/60 hover:bg-dex-bg/70"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".apk"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div
          className={`mb-3 grid h-14 w-14 place-items-center rounded-full transition-colors ${
            dragging ? "bg-dex-accent/20" : "bg-dex-elevated"
          }`}
        >
          <UploadCloud
            size={26}
            className={dragging ? "text-dex-accent" : "text-dex-muted"}
          />
        </div>
        <div className="text-sm font-medium text-dex-text">
          {dragging ? "Drop to decompile" : "Drag & drop an .apk here"}
        </div>
        <div className="mt-1 text-xs text-dex-muted">
          or click to browse · uploads then runs{" "}
          <span className="font-mono text-dex-text">apktool</span> +{" "}
          <span className="font-mono text-dex-text">jadx</span> in parallel
        </div>

        {pickedName && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-dex-elevated px-3 py-1.5 text-xs text-dex-text ring-1 ring-dex-border">
            <FileArchive size={14} className="text-dex-warn" />
            <span className="font-mono">{pickedName}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`chip ${
            decompiling
              ? "bg-dex-warn/15 text-dex-warn"
              : session
              ? "bg-dex-accent2/15 text-dex-accent2"
              : "bg-dex-elevated text-dex-muted"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {decompiling ? "Decompiling…" : session ? "Ready" : "Idle"}
        </span>
        {useMock && (
          <span className="chip bg-dex-purple/15 text-dex-purple">
            <Sparkles size={11} /> Mock Mode
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-dex-border bg-[#010409]">
        <div className="flex items-center gap-2 border-b border-dex-border bg-dex-panel px-3 py-2">
          <Terminal size={13} className="text-dex-accent2" />
          <span className="text-xs font-medium text-dex-text">
            Decompile Console
          </span>
          <span className="ml-auto font-mono text-[10px] text-dex-muted">
            {log.length} lines
            {log.length >= LOG_CAP ? ` (last ${LOG_CAP})` : ""}
          </span>
        </div>
        <TerminalLog />
      </div>
    </div>
  );
}
