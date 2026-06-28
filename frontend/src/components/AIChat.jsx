import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  Square,
  User,
  Sparkles,
  AlertTriangle,
  Trash2,
  Code2,
  Cpu,
} from "lucide-react";
import { useApp } from "../context/AppState.jsx";

/**
 * Right sidebar AI explainer. Renders the conversation (user snippets + streamed
 * assistant replies), supports manual follow-ups, and shows the currently
 * selected code snippet as a context preview. A 503/unreachable banner appears
 * when the backend or Ollama is down.
 */
export default function AIChat() {
  const {
    messages,
    aiBusy,
    aiError,
    pendingSnippet,
    explain,
    stopExplain,
    useMock,
    activeFile,
  } = useApp();
  const [draft, setDraft] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const send = () => {
    const text = draft.trim();
    if (!text || aiBusy) return;
    setDraft("");
    explain({
      code: text,
      language: activeFile?.language,
      file: activeFile?.path || "manual question",
    });
  };

  return (
    <aside className="flex h-full w-[360px] shrink-0 flex-col border-l border-dex-border bg-dex-panel">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-dex-border px-3 py-3">
        <div className="grid h-7 w-7 place-items-center rounded-md bg-dex-purple/15">
          <Bot size={16} className="text-dex-purple" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-dex-text">DexForge AI</div>
          <div className="flex items-center gap-1 text-[10px] text-dex-muted">
            <Cpu size={10} />
            {useMock ? "mock model" : "deepseek-coder · Ollama"}
          </div>
        </div>
      </div>

      {/* Error / status banner */}
      {aiError && (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded-md border border-dex-danger/40 bg-dex-danger/10 px-2.5 py-2 text-xs text-dex-danger">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">AI request failed</div>
            <div className="text-dex-danger/80">{aiError}</div>
            {!useMock && (
              <div className="mt-1 text-[11px] text-dex-muted">
                Ensure Ollama is running and the model is pulled
                (<span className="font-mono">ollama pull deepseek-coder</span>).
              </div>
            )}
          </div>
        </div>
      )}

      {/* Conversation */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <EmptyChat />
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) => (
              <Message key={i} message={m} />
            ))}
            {aiBusy && (
              <div className="flex items-center gap-1.5 text-xs text-dex-muted">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-dex-purple" />
                <span>analyzing…</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Context preview */}
      {pendingSnippet && (
        <div className="border-t border-dex-border bg-dex-bg/50 px-3 py-2">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-dex-muted">
            <Code2 size={11} />
            Context
            <span className="truncate font-mono normal-case text-dex-text/70">
              {pendingSnippet.file}
            </span>
          </div>
          <pre className="max-h-20 overflow-hidden rounded bg-[#010409] px-2 py-1 font-mono text-[11px] leading-snug text-dex-text/80 ring-1 ring-dex-border">
            {pendingSnippet.code.slice(0, 280)}
            {pendingSnippet.code.length > 280 ? "…" : ""}
          </pre>
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-dex-border p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder="Ask about the code, or select text in the editor…"
            className="min-h-[44px] flex-1 resize-none rounded-md bg-dex-bg px-2.5 py-2 text-xs text-dex-text outline-none ring-1 ring-dex-border placeholder:text-dex-muted focus:ring-dex-purple/60"
          />
          {aiBusy ? (
            <button onClick={stopExplain} className="btn bg-dex-danger/20 text-dex-danger hover:bg-dex-danger/30">
              <Square size={13} /> Stop
            </button>
          ) : (
            <button onClick={send} disabled={!draft.trim()} className="btn-primary">
              <Send size={13} /> Send
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function Message({ message }) {
  const isUser = message.role === "user";
  return (
    <div className="animate-fade-in">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
        {isUser ? (
          <>
            <User size={11} className="text-dex-accent" />
            <span className="text-dex-accent">You</span>
          </>
        ) : (
          <>
            <Sparkles size={11} className="text-dex-purple" />
            <span className="text-dex-purple">DexForge AI</span>
            {message.streaming && (
              <span className="ml-1 inline-flex gap-0.5">
                <span className="h-1 w-1 animate-pulse-dot rounded-full bg-dex-purple" />
              </span>
            )}
          </>
        )}
      </div>
      <div
        className={`rounded-lg px-3 py-2 text-[13px] leading-relaxed ${
          isUser
            ? "bg-dex-accent/10 text-dex-text"
            : "bg-dex-bg/60 text-dex-text ring-1 ring-dex-border"
        }`}
      >
        {isUser ? (
          <pre className="whitespace-pre-wrap break-words font-mono text-[12px]">
            {message.content}
          </pre>
        ) : (
          <MarkdownLite text={message.content || ""} />
        )}
      </div>
    </div>
  );
}

function EmptyChat() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-4 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-dex-purple/15">
        <Bot size={24} className="text-dex-purple" />
      </div>
      <p className="text-sm font-medium text-dex-text">DexForge AI Analyst</p>
      <p className="mt-1 text-xs text-dex-muted">
        Select code in the editor, right-click, and choose{" "}
        <span className="text-dex-purple">“Explain with DexForge AI”</span> — or
        type a question below.
      </p>
    </div>
  );
}

/**
 * Tiny markdown-ish renderer: bold **x**, inline `code`, ```fenced blocks```,
 * and ⚠️/list lines. Avoids a heavy dependency for the chat surface.
 */
function MarkdownLite({ text }) {
  const blocks = text.split(/```/);
  return (
    <div className="space-y-1.5">
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <pre
            key={i}
            className="overflow-x-auto rounded bg-[#010409] px-2 py-1.5 font-mono text-[11.5px] text-dex-text/90 ring-1 ring-dex-border"
          >
            {block.replace(/^[a-zA-Z0-9_-]*\n/, "").trimEnd()}
          </pre>
        ) : (
          <InlineText key={i} text={block} />
        )
      )}
    </div>
  );
}

function InlineText({ text }) {
  // split on **bold** and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <p className="whitespace-pre-wrap break-words">
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) {
          return (
            <strong key={i} className="font-semibold text-dex-text">
              {p.slice(2, -2)}
            </strong>
          );
        }
        if (p.startsWith("`") && p.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded bg-dex-elevated px-1 py-0.5 font-mono text-[12px] text-dex-accent"
            >
              {p.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </p>
  );
}
