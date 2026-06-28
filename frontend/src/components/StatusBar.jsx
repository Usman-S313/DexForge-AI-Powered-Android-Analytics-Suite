import {
  Circle,
  Wifi,
  WifiOff,
  Sparkles,
  Server,
  Github,
} from "lucide-react";
import { useApp } from "../context/AppState.jsx";

/**
 * Bottom status bar: backend connectivity, Mock Mode, active session, and a
 * quick legend. Mirrors the IDE status-line pattern.
 */
export default function StatusBar() {
  const { backendUp, useMock, forceMock, session, decompiling, activeFile } =
    useApp();

  const backendState = forceMock
    ? "mock-forced"
    : backendUp === null
    ? "probing"
    : backendUp
    ? "online"
    : "offline";

  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-dex-border bg-dex-panel px-3 text-[11px] text-dex-muted">
      <StatusItem
        icon={
          backendState === "online" ? (
            <Wifi size={11} className="text-dex-accent2" />
          ) : backendState === "offline" ? (
            <WifiOff size={11} className="text-dex-danger" />
          ) : (
            <Circle size={8} className="text-dex-warn" />
          )
        }
        label={
          backendState === "online"
            ? "Backend :8000"
            : backendState === "offline"
            ? "Backend offline"
            : backendState === "mock-forced"
            ? "Mock forced"
            : "Probing backend…"
        }
      />

      <Divider />

      {useMock && (
        <>
          <StatusItem
            icon={<Sparkles size={11} className="text-dex-purple" />}
            label="Mock Mode"
          />
          <Divider />
        </>
      )}

      <StatusItem
        icon={<Server size={11} className={decompiling ? "text-dex-warn" : "text-dex-muted"} />}
        label={
          decompiling ? "decompiling…" : session ? `session: ${session}` : "no session"
        }
      />

      {activeFile && (
        <>
          <Divider />
          <span className="truncate font-mono text-dex-text/70">
            {activeFile.path}
          </span>
        </>
      )}

      <div className="ml-auto flex items-center gap-3">
        <span className="hidden sm:inline">DexForge v0.1</span>
        <a
          href="https://github.com"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 hover:text-dex-text"
        >
          <Github size={11} />
        </a>
      </div>
    </footer>
  );
}

function StatusItem({ icon, label }) {
  return (
    <span className="flex items-center gap-1.5">
      {icon}
      <span className="truncate">{label}</span>
    </span>
  );
}

function Divider() {
  return <span className="h-3 w-px bg-dex-border" />;
}
