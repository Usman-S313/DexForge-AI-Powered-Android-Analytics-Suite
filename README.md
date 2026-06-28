<div align="center">

# 🔨 DexForge

**AI-Powered Automated Android Code Analytics Suite**

A modern desktop-style dashboard that wraps **APKTool** and **JADX** into a visual
decompilation pipeline, then plugs the extracted source into a local **Ollama** AI
analyst for deep code explanation and security review.

`React + Vite + Tailwind + Monaco` &nbsp;·&nbsp; `FastAPI + asyncio` &nbsp;·&nbsp; `Ollama (deepseek-coder)`

<img width="959" height="502" alt="Screenshot 2026-06-28 152301" src="https://github.com/user-attachments/assets/955685e7-9ffe-482a-89f7-768fad657aa1" />


</div>

---

## ✨ Features

- **Visual 3-zone dashboard** — file tree (left), Monaco code editor (center), AI chat (right), with a live status bar.
- **Drag & drop APK ingestion** — runs `apktool d` then `jadx -d` as async subprocesses, streaming terminal output live via SSE.
- **Isolated session workspaces** — each decompile job gets its own timestamped folder under `workspace/sessions/`. Nothing is ever wiped.
- **Custom Smali syntax highlighting** — Android bytecode opcodes (`invoke-*`, `.method`, `.field`, registers) render with a registered Monaco language.
- **Native "Explain with DexForge AI" action** — right-click a code selection in Monaco; the snippet is sent to a local Ollama model whose streamed reply lands in the AI panel.
- **Graceful degradation** — if `apktool`/`jadx`/`ollama` are missing, the backend returns clear HTTP 503s with install hints instead of crashing.
- **Mock Mode** — the frontend ships a full simulated decompiled project so the UI is 100% interactable with no backend or tools running.

---

## 🏗️ Architecture

```
DexForge/
├── frontend/   React + Vite + Tailwind + Monaco (dev server :5173)
│   └── src/
│       ├── components/   Sidebar, FileTree, FileUploader, TerminalLog,
│       │                 CodeEditor, AIChat, TabBar, StatusBar
│       ├── editor/       smaliLanguage.js (custom Monaco language)
│       ├── api/          client.js (fetch + SSE helpers)
│       ├── mock/         mockProject.js (feature-flagged demo data)
│       └── context/      AppState.jsx (global state + USE_MOCK flag)
└── backend/    FastAPI automation engine (:8000)
    ├── core/   apk_tool.py · jadx_tool.py · ai_agent.py
    └── routers/ decompile.py · files.py · ai.py (all SSE-streamed)
```

**Data flow:** drop `.apk` → `POST /api/decompile` (SSE logs) → `GET /api/tree` →
click file → `GET /api/file` → Monaco → select code → "Explain with DexForge AI" →
`POST /api/ai/explain` (SSE tokens from Ollama).

In dev, Vite proxies `/api` → `http://localhost:8000`.

---

## ✅ Prerequisites

| Tool | Why | Install |
|------|-----|---------|
| **Node.js ≥ 18** | Frontend | https://nodejs.org |
| **Python ≥ 3.10** | Backend | https://python.org |
| **APKTool** | Decode resources + smali | https://ibotpeaches.github.io/Apktool/ |
| **JADX** | Decompile to Java | https://github.com/skylot/jadx |
| **Ollama** | Local AI model server | https://ollama.com → `ollama pull deepseek-coder` |

> The app runs without APKTool/JADX/Ollama — those features simply report a clear 503.

---

## 🚀 Running It

### 1. Backend

```bash
cd backend
python -m pip install -r requirements.txt
python app.py            # serves http://localhost:8000
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev              # serves http://localhost:5173 (proxies /api -> :8000)
```

Open http://localhost:5173. With no backend reachable the app boots into **Mock Mode** automatically.

### Mock Mode

Set `VITE_USE_MOCK=true` in `frontend/.env.local` to force mock data regardless of backend status.

---

## 🔧 Configuration (backend)

All overridable via environment variables (see `backend/config.py`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `OLLAMA_URL` | `http://localhost:11434` | Ollama server base URL |
| `OLLAMA_MODEL` | `deepseek-coder` | Model used by the AI explainer |
| `APKTOOL_PATH` | `apktool` (PATH) | Path to apktool binary |
| `JADX_PATH` | `jadx` (PATH) | Path to jadx CLI |
| `DEXFORGE_WORKSPACE` | `../workspace` | Root decompile output dir |

---

## 📜 License

MIT — provided for authorized reverse-engineering, security research, and educational use.
