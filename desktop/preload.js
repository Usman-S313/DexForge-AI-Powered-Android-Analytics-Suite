/**
 * DexForge — Electron preload script.
 *
 * Runs in an isolated context with Node access, exposing a minimal, safe API
 * to the renderer. The app's UI talks to the backend over HTTP (same origin:
 * http://127.0.0.1:8000), so the bridge only needs to surface a couple of
 * host-side details.
 */

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("dexforge", {
  /** @returns {Promise<string>} the backend base URL the window was loaded from */
  backendUrl: () => ipcRenderer.invoke("dexforge:backend-url"),
  /** @returns {boolean} whether we're running inside the packaged desktop app */
  isDesktop: () => true,
  /** @returns {string} Electron version, surfaced in the status bar */
  version: process.versions.electron,
});
