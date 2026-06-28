/**
 * DexForge — Electron main process.
 *
 * Responsibilities:
 *   1. Locate and spawn the PyInstaller-packaged FastAPI backend
 *      (resources/backend/DexForgeBackend.exe in production, or run the Python
 *      source in dev mode when --dev is passed).
 *   2. Wait for the backend /health endpoint to come up (with a timeout).
 *   3. Open a BrowserWindow pointing at http://127.0.0.1:8000 — the backend
 *      serves the React UI itself, so there's only one process + one port.
 *   4. Show a splash window while the backend boots.
 *   5. Tear down the backend child on quit.
 *
 * The backend runs with DEXFORGE_DESKTOP=1 so it writes its workspace to
 * %APPDATA%/DexForge/workspace and serves the bundled frontend.
 */

const {
  app,
  BrowserWindow,
  shell,
  dialog,
  ipcMain,
} = require("electron");
const path = require("path");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const net = require("net");

const BACKEND_PORT = parseInt(process.env.DEXFORGE_PORT || "8000", 10);
const BACKEND_HOST = "127.0.0.1";
const BACKEND_URL = `http://${BACKEND_HOST}:${BACKEND_PORT}`;
const HEALTH_URL = `${BACKEND_URL}/health`;

const isDev = process.argv.includes("--dev");
const isPackaged = app.isPackaged;

let backendProc = null;
let mainWindow = null;
let splashWindow = null;
let booted = false;

// --------------------------------------------------------------------------- //
// Backend process management
// --------------------------------------------------------------------------- //

/**
 * Resolve the backend executable + its working directory.
 *  - packaged: resources/backend/DexForgeBackend.exe
 *  - dev:      python -m backend.app (from the repo root)
 */
function resolveBackend() {
  if (isDev) {
    const repoRoot = path.resolve(__dirname, "..");
    return {
      cmd: process.env.PYTHON || "python",
      args: ["-m", "backend.app"],
      cwd: repoRoot,
    };
  }
  const backendDir = path.join(process.resourcesPath, "backend");
  const exeName = process.platform === "win32" ? "DexForgeBackend.exe" : "DexForgeBackend";
  const exePath = path.join(backendDir, exeName);
  return { cmd: exePath, args: [], cwd: backendDir };
}

function startBackend() {
  const { cmd, args, cwd } = resolveBackend();
  if (!fs.existsSync(cmd) && !isDev) {
    dialog.showErrorBox(
      "DexForge backend missing",
      `Could not find the backend executable:\n\n${cmd}\n\nThe application cannot start.`
    );
    app.quit();
    return;
  }

  const env = { ...process.env, DEXFORGE_DESKTOP: "1", DEXFORGE_PORT: String(BACKEND_PORT) };
  backendProc = spawn(cmd, args, { cwd, env, windowsHide: false });

  backendProc.stdout.on("data", (d) => process.stdout.write(`[backend] ${d}`));
  backendProc.stderr.on("data", (d) => process.stderr.write(`[backend] ${d}`));
  backendProc.on("exit", (code, signal) => {
    if (!booted && !app.isQuitting) {
      // Backend died before the UI ever loaded.
      dialog.showErrorBox(
        "DexForge backend crashed",
        `The backend exited unexpectedly (code ${code}, signal ${signal}) before the UI loaded.`
      );
      app.quit();
    }
  });
}

function killBackend() {
  if (!backendProc) return;
  try {
    if (process.platform === "win32") {
      // taskkill the whole process tree so child java/jadx/apktool die too.
      spawn("taskkill", ["/pid", String(backendProc.pid), "/f", "/t"], {
        windowsHide: true,
      });
    } else {
      process.kill(backendProc.pid, "SIGTERM");
    }
  } catch {
    /* already gone */
  }
  backendProc = null;
}

// --------------------------------------------------------------------------- //
// Health polling
// --------------------------------------------------------------------------- //

function waitForBackend(maxMs = 60000, intervalMs = 300) {
  const deadline = Date.now() + maxMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(HEALTH_URL, (res) => {
        if (res.statusCode === 200) {
          resolve();
        } else {
          retry();
        }
        res.resume();
      });
      req.on("error", retry);
      req.setTimeout(2000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() > deadline) {
        reject(new Error("Backend did not become healthy in time"));
      } else {
        setTimeout(check, intervalMs);
      }
    };
    check();
  });
}

// --------------------------------------------------------------------------- //
// Windows
// --------------------------------------------------------------------------- //

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    show: true,
  });
  splashWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(SPLASH_HTML)}`);
  splashWindow.on("closed", () => (splashWindow = null));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: "#0d1117",
    title: "DexForge",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadURL(BACKEND_URL);

  mainWindow.once("ready-to-show", () => {
    booted = true;
    if (splashWindow) splashWindow.close();
    mainWindow.show();
    mainWindow.focus();
  });

  // Open external links in the user's browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  mainWindow.on("closed", () => (mainWindow = null));
}

// --------------------------------------------------------------------------- //
// App lifecycle
// --------------------------------------------------------------------------- //

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    createSplash();
    startBackend();
    try {
      await waitForBackend();
    } catch (err) {
      dialog.showErrorBox(
        "DexForge failed to start",
        `The backend did not respond in time.\n\n${err.message}\n\nEnsure port ${BACKEND_PORT} is free.`
      );
      killBackend();
      app.quit();
      return;
    }
    createMainWindow();
  });

  app.on("before-quit", (e) => {
    app.isQuitting = true;
    if (backendProc) {
      e.preventDefault();
      killBackend();
      // Give the OS a moment to tear down the tree, then quit for real.
      setTimeout(() => app.exit(0), 400);
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
}

// Allow the renderer to ask the backend URL (used by the UI status bar).
ipcMain.handle("dexforge:backend-url", () => BACKEND_URL);

// --------------------------------------------------------------------------- //
// Splash markup
// --------------------------------------------------------------------------- //

const SPLASH_HTML = `
<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  html,body{margin:0;height:100%;background:transparent;font-family:'Segoe UI',system-ui,sans-serif}
  .card{margin:0 auto;width:380px;background:#0d1117;border:1px solid #1f2937;border-radius:14px;
        padding:34px 28px;text-align:center;color:#c9d1d9;box-shadow:0 10px 40px rgba(0,0,0,.5)}
  .logo{font-size:30px;letter-spacing:-1px;font-weight:700;margin-bottom:6px}
  .logo span{color:#58a6ff}.logo i{color:#3fb950;font-style:normal}
  .sub{color:#8b949e;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:22px}
  .spinner{width:30px;height:30px;border:3px solid #1f2937;border-top-color:#58a6ff;border-radius:50%;
           margin:0 auto;animation:spin 0.8s linear infinite}
  .status{color:#8b949e;font-size:12px;margin-top:16px}
  @keyframes spin{to{transform:rotate(360deg)}}
</style></head>
<body>
  <div class="card">
    <div class="logo"><span>&lt;/&gt;</span> Dex<i>Forge</i></div>
    <div class="sub">Android Code Analytics</div>
    <div class="spinner"></div>
    <div class="status">Starting local analysis engine…</div>
  </div>
</body></html>
`;
