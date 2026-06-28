import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "../api/client.js";
import {
  MOCK_AI_RESPONSE,
  MOCK_DECOMPILE_LOG,
  MOCK_FILES,
  MOCK_SESSION,
  MOCK_TREE,
} from "../mock/mockProject.js";

/**
 * Central application state. Holds the active session, file tree, open file,
 * AI conversation, terminal log, and — importantly — the Mock Mode feature
 * flag. Mock Mode is forced ON by VITE_USE_MOCK=true; otherwise it auto-engages
 * when the backend is unreachable and relaxes once it comes back.
 */

const AppStateContext = createContext(null);

const FORCED_MOCK = String(import.meta.env.VITE_USE_MOCK || "").toLowerCase() === "true";
const LOG_CAP = 2000;

export function AppStateProvider({ children }) {
  // ---- Mock / backend health ----
  const [forceMock] = useState(FORCED_MOCK);
  const [backendUp, setBackendUp] = useState(null); // null = unknown, true/false

  // ---- Project state ----
  const [session, setSession] = useState(forceMock ? MOCK_SESSION : null);
  const [tree, setTree] = useState(forceMock ? MOCK_TREE : []);
  const [activeFile, setActiveFile] = useState(null); // { path, content, language }
  const [openTabs, setOpenTabs] = useState([]); // [{path, language}]

  // ---- Center panel tab + decompile log ----
  const [centerTab, setCenterTab] = useState("upload"); // "upload" | "editor"
  const [log, setLog] = useState(forceMock ? MOCK_DECOMPILE_LOG : []);
  const [decompiling, setDecompiling] = useState(false);
  const [recentSessions, setRecentSessions] = useState([]);

  // ---- AI conversation ----
  const [messages, setMessages] = useState([]); // {role, content, streaming?}
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [pendingSnippet, setPendingSnippet] = useState(null); // {code, language, file}

  const aiAbortRef = useRef(null);

  // ---- Backend probe (skip if forced mock) ----
  useEffect(() => {
    if (forceMock) return;
    let alive = true;
    api
      .pingBackend()
      .then((up) => alive && setBackendUp(up))
      .finally(() => {
        if (alive && backendUp === null) {
          // if probe finished false, set it explicitly
        }
      });
    // suppress unused warning in some linters
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceMock]);

  const useMock = forceMock || backendUp === false;

  const refreshSessions = useCallback(async () => {
    if (useMock) return;
    try {
      const data = await api.listSessions();
      setRecentSessions(data.sessions || []);
    } catch {
      /* backend may be mid-restart */
    }
  }, [useMock]);

  useEffect(() => {
    if (!useMock && backendUp) refreshSessions();
  }, [useMock, backendUp, refreshSessions]);

  // ---- File tree loading ----
  const loadTree = useCallback(
    async (sess) => {
      if (useMock) {
        setTree(MOCK_TREE);
        return;
      }
      const data = await api.getTree(sess);
      setTree(data.tree || []);
    },
    [useMock]
  );

  // ---- Open / read a file ----
  const openFile = useCallback(
    async (node) => {
      if (!node || node.type !== "file") return;
      // already open? just focus
      if (useMock && MOCK_FILES[node.path]) {
        setActiveFile({
          path: node.path,
          content: MOCK_FILES[node.path],
          language: node.language || detectLanguage(node.path),
        });
      } else if (!useMock) {
        const data = await api.getFile(node.path);
        setActiveFile({
          path: node.path,
          content: data.content,
          language: node.language || data.language || detectLanguage(node.path),
        });
      }
      setOpenTabs((prev) =>
        prev.some((t) => t.path === node.path)
          ? prev
          : [...prev, { path: node.path, language: node.language }]
      );
      setCenterTab("editor");
    },
    [useMock]
  );

  const closeTab = useCallback((path) => {
    setOpenTabs((prev) => prev.filter((t) => t.path !== path));
    setActiveFile((cur) => (cur?.path === path ? null : cur));
  }, []);

  const resumeSession = useCallback(
    async (sess) => {
      setSession(sess);
      setOpenTabs([]);
      setActiveFile(null);
      await loadTree(sess);
      setCenterTab("editor");
    },
    [loadTree]
  );

  const removeSession = useCallback(
    async (sess) => {
      if (useMock) return;
      await api.deleteSession(sess);
      if (session === sess) {
        setSession(null);
        setTree([]);
        setActiveFile(null);
        setOpenTabs([]);
      }
      await refreshSessions();
    },
    [useMock, session, refreshSessions]
  );

  // ---- Decompile (SSE) ----
  const decompile = useCallback(
    async (apkInput) => {
      setLog([]);
      setDecompiling(true);
      setCenterTab("upload");

      if (useMock) {
        for (const entry of MOCK_DECOMPILE_LOG) {
          await delay(120);
          setLog((prev) => appendLog(prev, entry));
        }
        setSession(MOCK_SESSION);
        setTree(MOCK_TREE);
        setDecompiling(false);
        return;
      }

      try {
        let apkPath = apkInput;
        if (apkInput instanceof File) {
          setLog((prev) =>
            appendLog(prev, {
              stream: "stdout",
              line: `Uploading ${apkInput.name} (${formatBytes(apkInput.size)})…`,
            })
          );
          const uploaded = await api.uploadApk(apkInput);
          apkPath = uploaded.apk_path;
          setLog((prev) =>
            appendLog(prev, { stream: "stdout", line: `Upload complete → ${apkPath}` })
          );
        }

        await api.streamDecompile(apkPath, (evt) => {
          const d = evt.data || {};
          switch (evt.event) {
            case "log": {
              const prefix = d.phase ? `[${d.phase}] ` : "";
              setLog((prev) =>
                appendLog(prev, { stream: d.stream || "stdout", line: `${prefix}${d.line ?? ""}` })
              );
              break;
            }
            case "session":
              setSession(d.session);
              break;
            case "progress":
              setLog((prev) =>
                appendLog(prev, {
                  stream: "stdout",
                  line: `[${d.phase || "start"}] running apktool + jadx in parallel…`,
                })
              );
              break;
            case "done":
              setSession(d.session);
              loadTree(d.session);
              refreshSessions();
              break;
            case "error":
              setLog((prev) =>
                appendLog(prev, {
                  stream: "stderr",
                  line: `ERROR: ${d.detail || d.message || JSON.stringify(d)}`,
                })
              );
              break;
            default:
              break;
          }
        });
      } catch (e) {
        setLog((prev) =>
          appendLog(prev, {
            stream: "stderr",
            line: `✗ ${e.message} (HTTP ${e.status ?? ""})`,
          })
        );
      } finally {
        setDecompiling(false);
      }
    },
    [useMock, loadTree, refreshSessions]
  );

  // ---- AI explain (SSE) ----
  const explain = useCallback(
    async (snippet) => {
      // snippet: {code, language, file}
      setPendingSnippet(snippet);
      setAiError(null);
      setAiBusy(true);

      if (useMock) {
        // Seed a user turn then stream the canned mock answer.
        setMessages((m) => [
          ...m,
          { role: "user", content: buildUserTurn(snippet) },
          { role: "assistant", content: "", streaming: true },
        ]);
        await streamMockText(MOCK_AI_RESPONSE, (acc) =>
          setMessages((m) => updateLastAssistant(m, acc))
        );
        setMessages((m) => endLastAssistant(m));
        setAiBusy(false);
        return;
      }

      // Live: append user turn + empty streaming assistant turn.
      setMessages((m) => [
        ...m,
        { role: "user", content: buildUserTurn(snippet) },
        { role: "assistant", content: "", streaming: true },
      ]);

      const ctrl = new AbortController();
      aiAbortRef.current = ctrl;

      let pendingTokens = "";
      let rafId = null;
      const flushTokens = () => {
        rafId = null;
        if (!pendingTokens) return;
        const chunk = pendingTokens;
        pendingTokens = "";
        setMessages((m) => appendLastAssistant(m, chunk));
      };
      const queueToken = (text) => {
        pendingTokens += text;
        if (!rafId) rafId = requestAnimationFrame(flushTokens);
      };

      try {
        await api.streamExplain(
          {
            code: snippet.code,
            language: snippet.language,
            file: snippet.file,
            model: undefined,
          },
          (evt) => {
            const d = evt.data || "";
            if (evt.event === "token") {
              queueToken(typeof d === "string" ? d : d.text || "");
            } else if (evt.event === "error") {
              const msg =
                (d && (d.detail || d.message)) || "Ollama request failed.";
              setAiError(msg);
              setMessages((m) => updateLastAssistant(m, `⚠️ ${msg}`));
            }
          },
          { signal: ctrl.signal }
        );
        if (rafId) cancelAnimationFrame(rafId);
        flushTokens();
        setMessages((m) => endLastAssistant(m));
      } catch (e) {
        const msg = e.name === "AbortError" ? "Stopped." : e.message;
        setAiError(msg);
        setMessages((m) => updateLastAssistant(m, `⚠️ ${msg}`));
      } finally {
        setAiBusy(false);
        aiAbortRef.current = null;
      }
    },
    [useMock]
  );

  const stopExplain = useCallback(() => {
    aiAbortRef.current?.abort();
  }, []);

  const value = useMemo(
    () => ({
      // health/mock
      forceMock,
      backendUp,
      useMock,
      // project
      session,
      tree,
      activeFile,
      openFile,
      openTabs,
      closeTab,
      loadTree,
      resumeSession,
      removeSession,
      recentSessions,
      refreshSessions,
      // center
      centerTab,
      setCenterTab,
      log,
      decompiling,
      decompile,
      // ai
      messages,
      aiBusy,
      aiError,
      pendingSnippet,
      explain,
      stopExplain,
      setBackendUp,
    }),
    [
      forceMock,
      backendUp,
      useMock,
      session,
      tree,
      activeFile,
      openFile,
      openTabs,
      closeTab,
      loadTree,
      resumeSession,
      removeSession,
      recentSessions,
      refreshSessions,
      centerTab,
      log,
      decompiling,
      decompile,
      messages,
      aiBusy,
      aiError,
      pendingSnippet,
      explain,
      stopExplain,
    ]
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useApp must be used within AppStateProvider");
  return ctx;
}

// ---------- helpers ----------

export function detectLanguage(path) {
  const ext = path.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "java":
      return "java";
    case "kt":
      return "kotlin";
    case "xml":
      return "xml";
    case "smali":
      return "smali";
    case "json":
      return "json";
    case "yml":
    case "yaml":
      return "yaml";
    case "md":
      return "markdown";
    default:
      return "plaintext";
  }
}

function buildUserTurn(snippet) {
  return `Explain this ${snippet.language || "code"} from \`${snippet.file || "selection"}\`:\n\n\`\`\`${snippet.language || ""}\n${snippet.code}\n\`\`\``;
}

function updateLastAssistant(messages, content) {
  const next = messages.slice();
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i].role === "assistant") {
      next[i] = { ...next[i], content, streaming: true };
      return next;
    }
  }
  return next;
}

function appendLastAssistant(messages, chunk) {
  const next = messages.slice();
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i].role === "assistant") {
      next[i] = { ...next[i], content: (next[i].content || "") + chunk, streaming: true };
      return next;
    }
  }
  return next;
}

function endLastAssistant(messages) {
  const next = messages.slice();
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i].role === "assistant") {
      next[i] = { ...next[i], streaming: false };
      return next;
    }
  }
  return next;
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function appendLog(prev, entry) {
  const next = [...prev, entry];
  if (next.length <= LOG_CAP) return next;
  return next.slice(next.length - LOG_CAP);
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Stream a string word-by-word into a callback (Mock Mode only). */
async function streamMockText(text, onAccumulated) {
  const tokens = text.split(/(\s+)/);
  let acc = "";
  for (const tok of tokens) {
    acc += tok;
    onAccumulated(acc);
    await delay(18);
  }
}
