# DexForge — Project Handover & Codebase Walkthrough

> **Audience:** A developer who needs to master this codebase end-to-end.
> **Version documented:** 0.1.0 · desktop-capable (Electron + PyInstaller + bundled JRE)
> **Role assumed:** Senior Technical Lead briefing you.

DexForge is an **AI-Powered Automated Android Code Analytics Suite**. It takes a compiled `.apk`, runs **APKTool** and **JADX** against it in parallel to reverse-engineer smali + Java sources, presents the result in a dark, IDE-like web dashboard (React + Monaco), and lets you select any code snippet and ask a **local Ollama model** to explain it — streaming the answer live.

It ships as three things at once:

1. A **web app** (Vite dev server + FastAPI backend) for development.
2. A **desktop folder** (`DexForge-win32-x64/DexForge.exe`) — Electron wrapping a PyInstaller-packaged backend with a bundled Java runtime, runnable with **zero prerequisites** except Ollama.
3. A **Mock Mode** — the entire UI is fully interactive with no backend running at all (great for demos).

---

## 1. FOLDER & ARCHITECTURE MAP

### 1.1 Repository tree

```
DexForge/
│
├── README.md                          ← Project overview + setup steps
├── .gitignore                         ← Ignores workspace/, node_modules/, dist/, build/, release/
├── backend.spec                       ← PyInstaller build spec (→ dist/DexForgeBackend/)
│
├── frontend/                          ── REACT + VITE + TAILWIND + MONACO
│   ├── index.html                     ← Vite HTML entry, loads Inter/JetBrains Mono fonts
│   ├── package.json                   ← react, @monaco-editor/react, lucide-react, vite, tailwind
│   ├── vite.config.js                 ← Vite config + /api → localhost:8000 proxy
│   ├── tailwind.config.cjs            ← Dark theme palette (dex.bg/panel/accent/…), animations
│   ├── postcss.config.cjs             ← tailwind + autoprefixer
│   ├── .env.example                   ← VITE_USE_MOCK, VITE_API_BASE
│   ├── public/
│   │   └── favicon.svg                ← Brand mark
│   └── src/
│       ├── main.jsx                   ← ReactDOM root, wraps App in AppStateProvider
│       ├── App.jsx                    ← 3-zone grid shell (Sidebar | Tabs | AIChat + StatusBar)
│       ├── index.css                  ← Tailwind directives, scrollbar/theme tokens, @apply utils
│       ├── api/
│       │   └── client.js              ← All HTTP + SSE helpers (single source of truth for calls)
│       ├── context/
│       │   └── AppState.jsx           ← Global state, Mock Mode flag, all async flows
│       ├── editor/
│       │   └── smaliLanguage.js       ← Custom Monaco language + "dexforge-dark" theme
│       ├── mock/
│       │   └── mockProject.js         ← Simulated tree/files/log/AI response (Mock Mode data)
│       └── components/
│           ├── Sidebar.jsx            ← Left: brand, search filter, FileTree host
│           ├── FileTree.jsx           ← Recursive collapsible tree (dirs/files, icons)
│           ├── TabBar.jsx             ← Center: Upload tab + one tab per open file
│           ├── FileUploader.jsx       ← Drag-drop .apk zone + live TerminalLog
│           ├── TerminalLog.jsx        ← Auto-scrolling SSE-fed console
│           ├── CodeEditor.jsx         ← Monaco; registers native "Explain with AI" action
│           ├── AIChat.jsx             ← Right: conversation, streaming, context preview
│           └── StatusBar.jsx          ← Bottom: backend/mock/session status chips
│
├── backend/                           ── PYTHON FASTAPI AUTOMATION ENGINE
│   ├── __init__.py                    ← Package marker
│   ├── __main__.py                    ← PyInstaller entry point (runs uvicorn on the app obj)
│   ├── app.py                         ← FastAPI app, routers, static serving, lifespan
│   ├── config.py                      ← ALL config: paths, tools, JRE, Ollama, SSE headers
│   ├── errors.py                      ← Domain errors + 503/404 JSON exception handlers
│   ├── workspace.py                   ← Session dir lifecycle + upload/delete + path safety
│   ├── core/
│   │   ├── __init__.py
│   │   ├── subprocess_runner.py       ← asyncio subprocess exec + line streaming + JAVA_HOME pin
│   │   ├── apk_tool.py                ← apktool d wrapper  (java -jar apktool.jar …)
│   │   ├── jadx_tool.py               ← jadx -d wrapper    (jadx.bat …)
│   │   ├── ai_agent.py                ← Ollama /api/generate streaming proxy
│   │   ├── http_client.py             ← Shared httpx.AsyncClient (lifespan-managed)
│   │   └── tree_cache.py              ← In-memory cache of rendered file trees
│   ├── routers/
│   │   ├── __init__.py
│   │   ├── decompile.py               ← /upload (multipart) + /decompile (SSE, parallel)
│   │   ├── files.py                   ← /sessions, /sessions/{id}, /tree, /file
│   │   └── ai.py                      ← /ai/explain (SSE)
│   ├── tools/                         ← BUNDLED EXTERNAL TOOLS (not in git; large)
│   │   ├── apktool.jar                ← APKTool 3.0.2
│   │   └── jadx-1.5.5/                ← JADX CLI (bin/jadx.bat + lib/*.jar)
│   ├── jre/                           ← Bundled minimal JRE (jlink, ~92 MB) — built, not in git
│   ├── requirements.txt               ← fastapi, uvicorn[standard], httpx, pydantic
│   ├── run.bat / run.sh               ← Dev launchers
│   └── upload/  (auto)                ← .apk staging area
│
├── desktop/                           ── ELECTRON SHELL + PACKAGING
│   ├── package.json                   ← electron + electron-builder; NSIS/portable config
│   ├── main.js                        ← Electron main: spawn backend, splash, window, teardown
│   ├── preload.js                     ← Secure context bridge (window.dexforge)
│   ├── pack-portable.js               ← Builds runnable folder WITHOUT winCodeSign
│   ├── build/
│   │   ├── icon.ico                   ← Multi-resolution app icon (16→256)
│   │   └── icon.png
│   └── build-tools/
│       ├── build_jre.bat              ← jlink → backend/jre/
│       ├── build_backend.bat          ← pyinstaller backend.spec
│       └── build_all.bat              ← Full pipeline: frontend → JRE → backend → Electron
│
├── workspace/                         ── DECOMPILE OUTPUT (gitignored, runtime data)
│   ├── sessions/                      ← One folder per decompile job
│   │   └── <apk>_<ts>_<hash>/
│   │       ├── apktool_out/           ← AndroidManifest.xml, smali/, res/
│   │       └── jadx_out/              ← sources/**/*.java
│   └── uploads/                       ← Uploaded APKs
│
├── dist/                              ── PyInstaller output (gitignored)
│   └── DexForgeBackend/
│       ├── DexForgeBackend.exe
│       └── _internal/                 ← tools/, jre/, frontend_dist/, Python deps
│
└── release/                           ── Electron packaging output (gitignored)
    └── DexForge-win32-x64/
        ├── DexForge.exe               ← FINAL: double-clickable desktop app
        └── resources/
            ├── app.asar               ← main.js + preload.js + package.json
            └── backend/               ← The whole PyInstaller bundle
```

### 1.2 Directory responsibilities (at a glance)

| Directory | Responsibility | Key trait |
|---|---|---|
| `frontend/src/` | The entire browser UI (React SPA) | Compiled by Vite to static `dist/` |
| `frontend/src/context/` | **One** global state object (no Redux) | React Context + `useCallback` |
| `frontend/src/components/` | Presentational + behavioral UI pieces | Pure Tailwind, no CSS files |
| `frontend/src/editor/` | Monaco language/theme registration | Custom `smali` grammar |
| `frontend/src/mock/` | Deterministic demo data | Enables UI dev with no backend |
| `backend/` | The automation engine + HTTP API | FastAPI, async throughout |
| `backend/core/` | Pure-logic modules (no HTTP) | Tools, AI, subprocess, cache |
| `backend/routers/` | HTTP endpoint definitions | Mounted into one FastAPI app |
| `backend/tools/` | Bundled binaries (jar + jadx) | Treated as opaque external CLIs |
| `desktop/` | Electron shell + build pipeline | Thin wrapper over the backend |
| `workspace/` | Runtime scratch disk | Created on demand, never in git |

---

## 2. SYSTEM ARCHITECTURE & DATA FLOW

### 2.1 High-level architecture

DexForge is a **two-process desktop application that masquerades as a single-window web app.** There is no database — all state is in-memory (frontend) or on-disk under `workspace/` (backend).

```
 ┌──────────────────────────────────────────────────────────────────────┐
 │                        DexForge.exe (Electron)                       │
 │  main.js spawns child, waits for /health, opens BrowserWindow        │
 └───────────────┬──────────────────────────────────┬───────────────────┘
                 │ spawn (DEXFORGE_DESKTOP=1)        │ loadURL
                 ▼                                   ▼
 ┌──────────────────────────────┐        ┌──────────────────────────────┐
 │   DexForgeBackend.exe        │        │   Chromium (renderer)        │
 │   (PyInstaller, FastAPI)     │        │   React + Monaco UI          │
 │                              │◀──────▶│                              │
 │  • serves dist/ at "/"       │  HTTP  │  • calls /api/* (fetch/SSE)  │
 │  • /api/*  (JSON + SSE)      │ + SSE  │  • Mock Mode fallback        │
 │                              │        │                              │
 │  core/ subprocess (java)     │        └──────────────────────────────┘
 └──────────────┬───────────────┘
                │ asyncio.create_subprocess_exec  (JAVA_HOME = bundled JRE)
                ▼
        ┌───────────────────────────────┐
        │  apktool.jar  +  jadx.bat     │   (bundled, run on bundled JRE)
        └───────────────────────────────┘
                                           ┌──────────────────────┐
                │ HTTP (httpx, stream)     │  Ollama :11434       │
                └────────────────────────▶│  qwen2.5-coder:7b    │
                                          │  (EXTERNAL service)  │
                                          └──────────────────────┘
```

**Five design pillars:**

1. **Single port.** In desktop mode the backend serves both the API (`/api/*`) **and** the built React UI (`/`). The Electron window simply points at `http://127.0.0.1:8000`. No separate web server, no CORS.
2. **Streaming first.** The two long-running operations (decompile, AI explain) use **Server-Sent Events**, not polling — stdout lines and model tokens reach the UI the instant they're produced.
3. **Process isolation for untrusted tools.** `apktool`/`jadx`/Ollama are launched as **async subprocesses / outbound HTTP**; a crash there can't take down the API server.
4. **Zero state in the backend.** Sessions are plain folders on disk; the only in-memory cache is the file-tree (invalidated on delete). No DB, no migrations.
5. **Graceful degradation.** Mock Mode (UI) + HTTP 503 with install hints (backend) mean the app is always *usable*, even if half its tools are missing.

### 2.2 Lifecycle of a core action — **"Drop an APK and watch it decompile"**

This is the most important flow to internalize. Every layer is involved.

```
USER ACTION                        FRONTEND (browser)                      BACKEND (FastAPI)                         EXTERNAL
─────────────────────────────────  ─────────────────────────────────────   ──────────────────────────────────────   ──────────────────
1. Drag AuthLens.apk onto dropzone
   FileUploader.jsx
        │
        ▼  onFiles() → decompile(File)
2. AppState.decompile(apkInput)
   ├─ setDecompiling(true), setLog([])
   └─ because apkInput is a File:
        ▼  api.uploadApk(file)
3.     POST /api/upload  (multipart)
        │                              ┌─ routers/decompile.py
        │                              │  upload_apk():
        │                              │   - validate .apk extension
        │                              │   - check size ≤ MAX_UPLOAD_BYTES
        │                              │   - workspace.save_upload()
        │                              │     → workspace/uploads/<slug>_<hash>.apk
        │                              └─ return {apk_path, filename, size}
        ▼  apkPath = uploaded.apk_path
4.   api.streamDecompile(apkPath, onEvent)
     POST /api/decompile (Accept: text/event-stream)
        │                              ┌─ routers/decompile.py
        │                              │  decompile(): StreamingResponse
        │                              │   _run(apk_path):
        │                              │    1. _resolve_apk_path() (finds the saved file)
        │                              │    2. workspace.create_session_dir()
        │                              │       → workspace/sessions/<apk>_<ts>_<hash>/
        │                              │       → makes apktool_out/ + jadx_out/
        │                              │    3. emit SSE "session" {session_id}
        │                              │    4. _run_parallel(): two asyncio tasks
        │                              │
        │                              │   ┌─ task A: apk_tool.decompile()
        │                              │   │   subprocess_runner.stream_command()
        │                              │   │     argv = [apktool.jar, "d", apk, "-o", out, "-f"]
        │                              │   │     → detect .jar → prefix [java, -jar]
        │                              │   │     → env JAVA_HOME = bundled JRE
        │                              │   │     → asyncio.create_subprocess_exec
        │                              │   │     → for each stdout line: yield {log} ─┐
        │                              │   │                                                   │
        │                              │   └─ task B: jadx_tool.decompile()  ────────────────┤
        │                              │        argv = [jadx.bat, "-d", out, "-j8", apk]      │  both run
        │                              │        → detect .bat → prefix [cmd.exe /c]           │  CONCURRENTLY
        │                              │        → acceptable_exit_codes=(0,1)                 │
        │                              │        → yield {log} ─────────────────────────────────┘
        │                              │
        │                              │   _pump_tool() merges both into one asyncio.Queue
        │                              │   main loop drains queue → emits SSE frames:
        │                              │     event: log     data: {stream, line, phase}
        │                              │     event: done    data: {session, tree_root}
        │                              │     event: error   data: {detail, install_steps}
        │                              └─ stream stays open until both tools finish
        │
        ▼  onEvent handles each frame:
5.   switch(evt.event)
     ├─ "log"      → appendLog([phase] line)  →  TerminalLog auto-scrolls
     ├─ "session"  → setSession(id)
     ├─ "done"     → setSession(id) + loadTree(id) + refreshSessions()
     └─ "error"    → appendLog(stderr, "ERROR: …")

6. loadTree(session)
   ▼  api.getTree(session)
     GET /api/tree?session=…
        │                              ┌─ routers/files.py
        │                              │  get_tree():
        │                              │   - check tree_cache.get(session)  ← fast path
        │                              │   - workspace.get_session_dir(session)
        │                              │   - _pick_tree_root(): prefer jadx_out, fall back apktool_out
        │                              │   - _walk(root): recursive, prunes build/.gradle/META-INF/.dex
        │                              │   - tree_cache.set()
        │                              └─ return {session, root, tree:[{name,path,type,language,children}]}
        ▼  setTree(tree)  →  Sidebar/FileTree re-renders the project tree

7. USER clicks MainActivity.java in FileTree
   ▼  openFile(node) → api.getFile(node.path)
     GET /api/file?path=sessions/…/jadx_out/sources/…/MainActivity.java
        │                              ┌─ routers/files.py get_file():
        │                              │   - resolve under WORKSPACE_DIR
        │                              │   - assert path stays inside workspace (no traversal)
        │                              │   - assert size ≤ MAX_FILE_BYTES
        │                              │   - read_text (utf-8, replace)
        │                              │   - language by extension
        │                              └─ return {path, language, content, size}
        ▼  setActiveFile({path,content,language})
           setCenterTab("editor") → CodeEditor loads Monaco with that content

8. USER selects code, right-clicks "Explain with DexForge AI"
   ▼  Monaco native action → explain({code,language,file})
     POST /api/ai/explain  (Accept: text/event-stream)
        │                              ┌─ routers/ai.py explain():
        │                              │   StreamingResponse(_stream(req))
        │                              │   ai_agent.explain():
        │                              │    - build prompt (code + persona system prompt)
        │                              │    - http_client.get_client().stream("POST",
        │                              │        OLLAMA_URL/api/generate, json={model,system,prompt,stream})
        │                              │    - for each NDJSON line: obj.response → yield token ─┐
        │                              └─ emit SSE: event: token data:{text} ──────────────────────┘
        │
        ▼  onEvent("token"): queueToken(text)
           (requestAnimationFrame-batched into the last assistant message)
           AIChat renders markdown live as tokens arrive
```

**Key takeaway:** The frontend never "polls." It opens an SSE stream and reacts to discrete events (`log`, `session`, `done`, `token`, `error`). This is what makes the live terminal and the typewriter-AI feel instant.

---

## 3. CORE UTILITIES & LOGIC BREAKDOWN

The "brain" of DexForge is small and concentrated. Here are the modules that matter most, in priority order.

### 3.1 `backend/core/subprocess_runner.py` — *the process engine*

The single most important file. Every external tool (apktool, jadx) is funneled through it.

**Responsibility:** Run a CLI binary as an **async subprocess**, merge its stdout+stderr, and yield lines as they arrive — while pinning the Java version, tolerating partial-failure exit codes, and raising structured errors.

| Function | Inputs | Core operation | Output |
|---|---|---|---|
| `_resolve_tool(name, configured)` | tool label, configured path | Validates the binary exists (abs path or on PATH) | The executable path, or raises `ToolError` |
| `stream_command(name, argv, *, cwd, acceptable_exit_codes)` | tool label, full argv, optional cwd + allowed exit codes | Builds a subprocess `env` with `JAVA_HOME`/`PATH` pinned to the bundled JRE; if `argv[0]` is a `.jar` it prefixes `[java, -jar]`; if `.bat` on Windows it prefixes `[cmd.exe, /c]`; spawns via `asyncio.create_subprocess_exec`; reads lines from the merged stream | **Async generator** of `{stream:"stdout"|"stderr", line}`; raises `ToolError` on bad exit |

```python
# The crux: jar → java -jar, bat → cmd /c, env pins the bundled JRE
if binary.lower().endswith(".jar"):
    execution_args = [config.JAVA_EXE, "-jar"] + cmd_args
elif binary.lower().endswith((".bat", ".cmd")) and os.name == "nt":
    execution_args = ["cmd.exe", "/c", binary] + cmd_args[1:]
```

**Why it's clever:** It's the *only* place that knows Java must be involved. Both apktool and jadx just declare their argv; the runner figures out the launching mechanics. That's why switching from "java on PATH" to "bundled JRE" was a one-line config change — the runner was already abstracted.

### 3.2 `backend/config.py` — *the configuration brain*

**Responsibility:** Resolve **every** external dependency path and tunable knob, in a way that works identically in dev (source tree) and packaged (frozen PyInstaller exe) modes.

| Member | What it resolves | Dev value | Packaged value |
|---|---|---|---|
| `FROZEN` | `sys.frozen` + `_MEIPASS` present | `False` | `True` |
| `DESKTOP_MODE` | env `DEXFORGE_DESKTOP=1` | `False` | `True` |
| `BACKEND_DIR` | where tools/jre live | `repo/backend` | `dir of DexForgeBackend.exe` |
| `DATA_ROOT` | where bundled data lives | = BACKEND_DIR | `_MEIPASS` (`_internal/`) |
| `WORKSPACE_DIR` | decompile output | `repo/workspace` | `%APPDATA%/DexForge/workspace` |
| `STATIC_DIR` | built frontend | `frontend/dist` | `_internal/frontend_dist` |
| `JAVA_EXE` | java executable | Android Studio JBR | **bundled `jre/bin/java`** |
| `APKTOOL_PATH` | apktool | `tools/apktool.jar` | same, under DATA_ROOT |
| `JADX_PATH` | jadx | `tools/jadx-1.5.5/bin/jadx.bat` | same |
| `OLLAMA_MODEL` | AI model | `qwen2.5-coder:7b` | same |
| `SSE_HEADERS` | anti-buffering headers | — | — |

```python
# The path-safety trick: bundled data is found via DATA_ROOT, which is
# _MEIPASS when frozen, so the SAME _bundled("tools","apktool.jar") call
# works in dev (backend/tools/) and packaged (_internal/tools/).
def _bundled(*parts):
    return DATA_ROOT.joinpath(*parts)
```

**Why it matters:** This file is why the app is portable. Mess it up and the packaged exe silently can't find its tools.

### 3.3 `backend/routers/decompile.py` — *the orchestration endpoint*

**Responsibility:** Turn "decompile this APK" into a live, parallel, streamed event sequence.

| Function | Inputs | Core operation | Output |
|---|---|---|---|
| `upload_apk(file: UploadFile)` | multipart file | validate ext/size → `workspace.save_upload` | `{apk_path, filename, size}` |
| `_resolve_apk_path(apk_path)` | a path or bare filename | Searches uploads/, cwd, Downloads/, Desktop/ | Absolute APK path, or `SessionError` |
| `_pump_tool(phase, iterator, queue)` | phase label, async gen, queue | Pumps one tool's lines into a shared `asyncio.Queue` | Pushes `("log"|"error"|"done", payload)` |
| `_run_parallel(apk_path, a_out, j_out)` | paths | Starts **two concurrent** tasks (apktool + jadx), drains the merged queue | Async gen of SSE frames |
| `_run(apk_path)` | apk path | create session → emit "session" → run parallel → emit "done"/"error" | Async gen of SSE frames |
| `decompile(req)` | `DecompileRequest{apk_path}` | Wrap `_run` in `StreamingResponse` with `SSE_HEADERS` | SSE stream |

```python
# The parallelism: both tools pump into ONE queue, ONE loop drains it
tasks = [
    asyncio.create_task(_pump_tool("apktool", apk_tool.decompile(...), queue)),
    asyncio.create_task(_pump_tool("jadx",    jadx_tool.decompile(...),   queue)),
]
while finished < len(tasks):
    kind, payload = await queue.get()   # interleaved output from both tools
```

### 3.4 `backend/core/ai_agent.py` — *the Ollama proxy*

**Responsibility:** Talk to Ollama's `/api/generate` and turn its NDJSON token stream into an async iterator of strings.

| Function | Inputs | Core operation | Output |
|---|---|---|---|
| `_build_prompt(code, language, file)` | code + metadata | Wraps code in a fenced block with a Roman-Urdu/English instruction | Prompt string |
| `explain(code, *, language, file, model)` | the selected snippet | POST to Ollama with `stream:true`; parse each `\n`-delimited JSON; yield `obj["response"]` | Async gen of `str` tokens; raises `OllamaError` |

```python
async for raw in resp.aiter_lines():
    obj = json.loads(raw)
    if obj.get("response"): yield obj["response"]   # one token at a time
    if obj.get("done"): return                       # Ollama's end signal
```

### 3.5 `frontend/src/context/AppState.jsx` — *the frontend brain*

**Responsibility:** The **entire** application state and every async flow lives here. Every component reads from this single Context; nothing else holds state.

Key state fields (all `useState`):
`forceMock`, `backendUp`, `useMock`, `session`, `tree`, `activeFile`, `openTabs`, `centerTab`, `log` (capped at 2000 lines), `decompiling`, `messages`, `aiBusy`, `aiError`, `pendingSnippet`, `recentSessions`.

Key callbacks (all `useCallback`, memoized):
| Function | Role |
|---|---|
| `decompile(apkInput)` | Uploads if File, then opens the SSE stream and dispatches every event to state |
| `explain(snippet)` | Seeds a user message + empty assistant message, streams tokens via `requestAnimationFrame` batching |
| `openFile(node)` | Fetches file content, sets activeFile, opens a tab |
| `loadTree(session)` | Fetches `/tree` and stores it |
| `resumeSession` / `removeSession` | Switch to or delete a past session |
| `stopExplain()` | Aborts the in-flight AI request |

```js
// The AI streaming trick: batch tokens into one state update per animation frame
// so 400 tokens/sec don't trigger 400 React re-renders.
const queueToken = (text) => {
  pendingTokens += text;
  if (!rafId) rafId = requestAnimationFrame(flushTokens);
};
```

### 3.6 `frontend/src/api/client.js` — *the network boundary*

**Responsibility:** The **only** file that calls `fetch`. Every component imports `api` from here.

| Method | HTTP | Purpose |
|---|---|---|
| `api.getTree(session)` | GET `/tree` | Fetch a session's file tree |
| `api.getFile(path)` | GET `/file` | Read a file into Monaco |
| `api.listSessions()` | GET `/sessions` | Recent projects list |
| `api.deleteSession(id)` | DELETE `/sessions/{id}` | Remove a session |
| `api.uploadApk(file)` | POST `/upload` (multipart) | Stage an APK, get its server path |
| `api.streamDecompile(apkPath, onEvent)` | POST `/decompile` | **SSE** decompile log stream |
| `api.streamExplain(payload, onEvent)` | POST `/ai/explain` | **SSE** Ollama token stream |
| `api.pingBackend()` | GET `/health` | 1.5 s probe to toggle Mock Mode |

```js
// The SSE-over-POST reader (EventSource is GET-only, so we stream fetch bodies)
while ((sep = buffer.indexOf("\n\n")) !== -1) {
  const evt = parseSseFrame(buffer.slice(0, sep));
  buffer = buffer.slice(sep + 2);
  if (evt) onEvent(evt);   // → AppState dispatches by evt.event
}
```

---

## 4. API ENDPOINTS & INTEGRATIONS

### 4.1 All HTTP routes

| Method | Path | Body/Query | Returns | Purpose |
|---|---|---|---|---|
| `GET` | `/health` | — | `{status, ollama_model, desktop}` | Liveness probe; drives Mock Mode |
| `GET` | `/` | — | `index.html` (desktop) **or** JSON index (dev) | Serves the React app |
| `GET` | `/{path}` | — | `index.html` | SPA fallback for client-side routing |
| `POST` | `/api/upload` | multipart `file` | `{apk_path, filename, size}` | Stage an uploaded APK |
| `POST` | `/api/decompile` | `{apk_path}` | **SSE** stream | Run apktool + jadx in parallel |
| `GET` | `/api/sessions` | — | `{sessions:[{session, created_at}]}` | List decompile history |
| `DELETE` | `/api/sessions/{id}` | — | `{deleted}` | Remove a session + cached tree |
| `GET` | `/api/tree` | `?session=` | `{session, root, tree[], cached}` | Project file tree (cached) |
| `GET` | `/api/file` | `?path=&session=` | `{path, language, content, size}` | Read a file for Monaco |
| `POST` | `/api/ai/explain` | `{code, language, file, model?}` | **SSE** stream | Ollama explanation |

**SSE event vocabulary** (used by both streaming endpoints):

| `event:` | `data:` payload | Meaning |
|---|---|---|
| `session` | `{session}` | New session created |
| `log` | `{stream, line, phase}` | One stdout/stderr line (`phase` = apktool\|jadx) |
| `progress` | `{phase}` | Phase boundary marker |
| `token` | `{text}` | One Ollama token |
| `done` | `{session, tree_root}` \| `{model}` | Success, stream will close |
| `error` | `{detail, missing_tool?, install_steps?}` | Failure |

### 4.2 Third-party tools, SDKs & heavy libraries

| Component | Role | How DexForge uses it |
|---|---|---|
| **APKTool 3.0.2** (`apktool.jar`) | Decode APK → `AndroidManifest.xml`, smali, resources | `java -jar apktool.jar d <apk> -o <dir> -f` |
| **JADX 1.5.5** (`jadx.bat`) | Disassemble dex → Java sources | `jadx -d <dir> -j8 <apk>` |
| **Ollama** (`:11434`) | Local LLM server | `POST /api/generate` with `stream:true`; model `qwen2.5-coder:7b` |
| **Java 17+ JRE** (bundled, jlink) | Runs the jars | Pinned via `JAVA_HOME` in the subprocess `env` |
| **Monaco Editor** (`@monaco-editor/react`) | The code viewer | Read-only; custom `smali` language + `dexforge-dark` theme |
| **FastAPI + Uvicorn** | HTTP framework + ASGI server | Async routers, SSE via `StreamingResponse` |
| **httpx** | Async HTTP client | Ollama streaming proxy |
| **PyInstaller 6.x** | Backend packaging | `backend.spec` → `DexForgeBackend.exe` |
| **Electron 33** | Desktop shell | `main.js` spawns backend, opens `BrowserWindow` |
| **Vite + React 18 + Tailwind 3** | Frontend build + UI | Single-page dark dashboard |
| **Lucide React** | Icons | Sidebar/editor/chat iconography |

---

## 5. STATE MANAGEMENT & DATA MODELS

### 5.1 There is no database — by design

DexForge is **stateless across restarts** (by intent). Everything lives in one of three places:

1. **Frontend memory** (`AppState` Context) — the live UI state. Lost on refresh.
2. **The filesystem** (`workspace/`) — the source of truth. Survives restarts.
3. **One in-memory cache** (`tree_cache`) — the only server-side state, rebuilt on demand.

### 5.2 Frontend state shape

```js
// AppState.jsx — the single source of truth for the UI
{
  forceMock: bool,           // VITE_USE_MOCK=true forces it
  backendUp: bool|null,      // null = still probing
  useMock: bool,             // derived: forceMock || backendUp === false

  session: string|null,      // active session id
  tree: TreeNode[],          // current project tree
  activeFile: {path, content, language} | null,
  openTabs: [{path, language}],   // editor tabs
  centerTab: "upload"|"editor",

  log: LogEntry[],           // capped at 2000 entries
  decompiling: bool,
  recentSessions: [{session, created_at}],

  messages: ChatMsg[],       // {role:"user"|"assistant", content, streaming?}
  aiBusy: bool,
  aiError: string|null,
  pendingSnippet: {code, language, file} | null,
}
```

### 5.3 Backend data models

**TreeNode** (returned by `/tree`):
```json
{ "name": "MainActivity.java", "path": "sessions/…/sources/…/MainActivity.java",
  "type": "file", "language": "java" }
// or for a directory:
{ "name": "sources", "path": "…", "type": "dir", "children": [ ... ] }
```

**ChatMsg** (frontend only; backend is stateless for chat):
```js
{ role: "user"|"assistant", content: string, streaming?: bool }
```

**Session on disk** (the real data model):
```
workspace/sessions/<apk>_<ts>_<hash>/      ← the session_id IS this folder name
├── apktool_out/   AndroidManifest.xml, smali/, res/
└── jadx_out/      sources/**/*.java
```

**tree_cache** (in-process):
```python
_cache: dict[session_id -> (root_name: str, tree: list[dict])]
# invalidated on session delete; survives for the process lifetime otherwise
```

### 5.4 State lifecycle rules

| Event | Frontend state change | Backend state change |
|---|---|---|
| App boots | Probe `/health` → set `backendUp` | None |
| Upload APK | Log "uploading…" | `workspace/uploads/<slug>_<hash>.apk` written |
| Decompile done | setSession, setTree, refreshSessions | `sessions/<id>/` folder created, `tree_cache.set` |
| Open file | setActiveFile, push openTab | None (read-only) |
| Delete session | removeSession clears tree if active | `shutil.rmtree`, `tree_cache.invalidate` |
| Window close | N/A | Electron kills the backend child tree |

---

## 6. ERROR HANDLING & SECURITY EDGE CASES

### 6.1 The domain-error hierarchy

```
DexForgeError (base)
├── ToolError      → HTTP 503  (tool missing OR non-zero exit)
├── OllamaError    → HTTP 503  (Ollama unreachable / bad status)
└── SessionError   → HTTP 404  (bad session/path/path-traversal)
```

Every error surfaces as a **clean JSON body**, never a raw 500:

```json
// 503 when apktool isn't installed
{
  "detail": "Required tool 'apktool' was not found on PATH …",
  "missing_tool": "apktool",
  "install_steps": "Install APKTool: https://…"
}
```

This is wired via a single global handler:
```python
app.add_exception_handler(DexForgeError, dexforge_error_handler)
```

### 6.2 Defensive validations (where to look)

| Threat / failure | Where it's handled | How |
|---|---|---|
| **Path traversal** (`../../etc/passwd`) | `workspace.get_session_dir`, `files.get_file`, `workspace.safe_join` | Reject `/`, `\`, `..` in session ids; `Path.relative_to()` containment check |
| **APK upload too large** | `workspace.save_upload` | `len(data) > MAX_UPLOAD_BYTES` (default 200 MB) → `SessionError` |
| **File too large for editor** | `files.get_file` | `size > MAX_FILE_BYTES` (512 KB) → `SessionError` with limit |
| **Binary file requested** | `files.get_file` | Detects null bytes in first 8 KB → `SessionError` |
| **JADX "partial failure" (exit 1)** | `subprocess_runner` | `acceptable_exit_codes=(0,1)` — 17,025 classes still produced |
| **Java not found** | `config._resolve_java` → `subprocess_runner` | `ToolError(missing_tool="java")` with install hint |
| **Ollama down** | `ai_agent.explain` | `httpx.HTTPError` → `OllamaError` → SSE `error` event |
| **Wrong Ollama model** | `ai_agent.explain` | Non-200 → `OllamaError` with the model name in the message |
| **Backend unreachable (UI)** | `AppState` + `api.pingBackend` | 1.5 s probe fails → `useMock=true` → UI still works |
| **User aborts AI mid-stream** | `AppState.stopExplain` | `AbortController.abort()` → fetch rejects → "Stopped." |
| **Permissions reading a dir** | `files._walk` | `try/except PermissionError` → skip |
| **Bad UTF-8 in a file** | `files.get_file` | `read_text(errors="replace")` → fallback latin-1 |
| **SSE buffering by proxies** | `config.SSE_HEADERS` | `Cache-Control: no-cache`, `X-Accel-Buffering: no` |
| **Concurrent decompile conflicts** | `workspace.create_session_dir` | Timestamp + `secrets.token_hex(3)` → unique dir, never wipes |
| **Electron backend crash** | `desktop/main.js` | `exit` handler before `booted` → error dialog + `app.quit` |
| **Port 8000 in use** | `desktop/main.js` | `waitForBackend` rejects after 60 s → error dialog |

### 6.3 What happens on unexpected failure

```
Backend raises DexForgeError
        │
        ▼
Global handler converts → JSON {detail, ...} with correct status code
        │
        ▼
For SSE endpoints: the generator emits an "error" event then closes
        │
        ▼
Frontend onEvent("error") → appendLog(stderr) and/or setAiError(message)
        │
        ▼
UI shows a red banner with the install steps; never crashes
```

---

## 7. CONFIGURATION & ENVIRONMENT

### 7.1 Environment variables

| Variable | Default | Where read | Effect |
|---|---|---|---|
| `DEXFORGE_DESKTOP` | `0` | `config.py` | `1` → workspace goes to `%APPDATA%/DexForge`, frontend served from `/` |
| `DEXFORGE_WORKSPACE` | `repo/workspace` | `config.py` | Override the workspace root |
| `DEXFORGE_HOST` / `DEXFORGE_PORT` | `127.0.0.1` / `8000` | `__main__.py` | Bind address |
| `DEXFORGE_LOG_LEVEL` | `info` | `__main__.py` | Uvicorn verbosity |
| `APKTOOL_PATH` | `tools/apktool.jar` | `config.py` | Override apktool location |
| `JADX_PATH` | `tools/jadx-1.5.5/bin/jadx.bat` | `config.py` | Override jadx location |
| `JADX_THREADS` | `8` | `config.py` | jadx `-j` worker count |
| `JAVA_HOME` | (auto) | `config.py` | Force a Java install; bundled JRE wins anyway |
| `OLLAMA_URL` | `http://localhost:11434` | `config.py` | Ollama server base |
| `OLLAMA_MODEL` | `qwen2.5-coder:7b` | `config.py` | Model used by `/ai/explain` |
| `DEXFORGE_MAX_UPLOAD_MB` | `200` | `config.py` | APK upload ceiling |
| `DEXFORGE_MAX_FILE_KB` | `512` | `config.py` | Editor preview ceiling |
| `VITE_USE_MOCK` | `false` | `frontend/.env.local` | Force UI Mock Mode |
| `VITE_API_BASE` | `/api` | `frontend/.env.local` | Override the API base URL |
| `PYTHON` | `python` | `desktop/main.js` (dev) | Python binary for dev mode |

### 7.2 "Hidden rules" — the non-obvious configuration

These aren't env vars but are **critical runtime conventions**:

1. **`sys._MEIPASS` is the source of truth when frozen.** Bundled data (tools, JRE, frontend) lives there. `config.DATA_ROOT` abstracts it. If you add a new bundled asset, you must (a) add it to `backend.spec` `datas` and (b) resolve it via `config._bundled(...)`.

2. **The JRE is found by walking `DATA_ROOT` then `BACKEND_DIR`.** In dev it's `backend/jre/`; packaged it's `_internal/jre/`. If you move it, update `_resolve_java`.

3. **JADX is launched as `jadx.bat`, which reads `JAVA_HOME`.** The runner injects `JAVA_HOME = bundled JRE` into the subprocess `env` — without this, jadx falls back to whatever `java` is on PATH (often an ancient JRE 8 that can't run jadx 1.5). **This single line is what makes the bundled JRE actually get used.**

4. **`.jar` and `.bat` get special launch wrappers** in `subprocess_runner` (java -jar / cmd /c). A plain binary name is run directly. Don't bypass this — it's the only reason apktool.jar runs on a machine without system Java.

5. **`DESKTOP_MODE` redirects the workspace to AppData.** This is mandatory because the install folder (`Program Files`) isn't user-writable. If a decompile ever "fails with permission denied" in a packaged build, this flag didn't get set.

6. **The file tree cache is keyed by session id and invalidated only on delete.** Re-decompiling the same APK creates a *new* session id, so the cache is always consistent — you never need manual invalidation.

7. **Mock Mode auto-engages** when `/health` fails within 1.5 s on boot. It's not a setting you toggle at runtime; it's a one-time boot probe. To *force* it, set `VITE_USE_MOCK=true`.

8. **SSE streams need three headers** (`Cache-Control`, `Connection`, `X-Accel-Buffering`) defined once in `config.SSE_HEADERS` and applied to every `StreamingResponse`. Strip them and the live terminal "freezes" until the whole stream finishes buffering.

9. **The frontend build is served by the backend, not a separate server.** `app.py` mounts `frontend/dist` at `/` with an SPA fallback. In dev you run Vite separately (with its `/api` proxy); in production there is *only* the backend.

10. **Electron's `extraResources` path is `backend`.** `main.js` looks for `resources/backend/DexForgeBackend.exe`. The pack-portable script replicates this. If you rename either side, the desktop app can't find its backend.

---

## Appendix A — Running each mode

| Mode | Command | What you get |
|---|---|---|
| **Dev (web)** | `cd backend && python app.py` + `cd frontend && npm run dev` → open `:5173` | Hot-reload UI + backend; Vite proxies `/api` |
| **Dev (desktop)** | `cd desktop && npm run dev` | Electron window; spawns `python -m backend.app` |
| **Packaged desktop** | Run `release/DexForge-win32-x64/DexForge.exe` | Self-contained; no prerequisites except Ollama |
| **Mock only** | `frontend && VITE_USE_MOCK=true npm run dev` | UI with simulated data, no backend at all |

## Appendix B — Rebuild from scratch

```bash
# 1. Frontend
cd frontend && npm install && npm run build

# 2. Minimal JRE (needs a JDK with jmods — Gradle's jbr-17 works)
desktop\build-tools\build_jre.bat

# 3. Backend exe
cd .. && python -m PyInstaller backend.spec --noconfirm --clean

# 4. Desktop folder (bypasses winCodeSign symlink issue)
cd desktop && node pack-portable.js
#   → release/DexForge-win32-x64/DexForge.exe
```

To produce an NSIS *installer* instead of a portable folder, run `npm run dist` from `desktop/` as **Administrator** or with Windows **Developer Mode** enabled (the winCodeSign helper needs symlink privilege).

---

**You now have the mental model of the entire codebase.** The five things to remember: (1) one backend, one port, SSE for everything slow; (2) `subprocess_runner` is where Java meets Python; (3) `config.py` is why packaged ≠ dev; (4) `AppState` is the frontend's only brain; (5) there is no database — the filesystem *is* the database.
