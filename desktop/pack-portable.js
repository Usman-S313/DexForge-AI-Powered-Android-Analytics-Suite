#!/usr/bin/env node
/**
 * DexForge portable packer.
 *
 * Assembles a runnable Windows Electron app folder at release\DexForge-win32-x64\
 * WITHOUT going through electron-builder's winCodeSign helper (which fails when
 * the current Windows account lacks the symlink privilege).
 *
 * Layout produced:
 *   release\DexForge-win32-x64\
 *     DexForge.exe          (renamed electron.exe)
 *     *.dll, *.pak, locales\...   (Electron framework)
 *     resources\
 *       app.asar             (our main.js + preload.js + package.json)
 *       backend\             (the PyInstaller-packaged FastAPI + tools + JRE)
 *
 * The result is a double-clickable, self-contained folder the user can zip and
 * run from anywhere. It is byte-for-byte equivalent to `electron-builder --dir`
 * minus the code-signing step (which unsigned builds skip anyway).
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const DESKTOP = path.join(ROOT, "desktop");
const OUT = path.join(ROOT, "release", "DexForge-win32-x64");
const ELECTRON_DIST = path.join(DESKTOP, "node_modules", "electron", "dist");
const BACKEND = path.join(ROOT, "dist", "DexForgeBackend");

function log(msg) {
  console.log(`[pack] ${msg}`);
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

// ---- 1. Validate inputs ----
log("checking inputs...");
if (!fs.existsSync(path.join(ELECTRON_DIST, "electron.exe"))) {
  throw new Error("electron.exe not found at " + ELECTRON_DIST);
}
if (!fs.existsSync(path.join(BACKEND, "DexForgeBackend.exe"))) {
  throw new Error("backend exe not found at " + BACKEND);
}

// ---- 2. Clean + copy framework ----
log("preparing output dir: " + OUT);
rmrf(OUT);
fs.mkdirSync(OUT, { recursive: true });

log("copying Electron framework...");
// Copy everything from the Electron dist EXCEPT the default app (resources/default_app.asar)
for (const entry of fs.readdirSync(ELECTRON_DIST, { withFileTypes: true })) {
  if (entry.name === "resources") continue; // handled below
  const s = path.join(ELECTRON_DIST, entry.name);
  const d = path.join(OUT, entry.name);
  if (entry.isDirectory()) copyDir(s, d);
  else fs.copyFileSync(s, d);
}

// ---- 3. Build app.asar from our source ----
log("building app.asar...");
const asarUtil = require("asar");
const staging = path.join(OUT, "_app_staging");
rmrf(staging);
fs.mkdirSync(staging, { recursive: true });
for (const f of ["main.js", "preload.js", "package.json"]) {
  const src = path.join(DESKTOP, f);
  const dst = path.join(staging, f);
  fs.copyFileSync(src, dst);
}
// Verify all three landed before asar (it does async globbing).
for (const f of ["main.js", "preload.js", "package.json"]) {
  if (!fs.existsSync(path.join(staging, f))) {
    throw new Error(`staging copy failed for ${f}`);
  }
}
const resourcesDir = path.join(OUT, "resources");
fs.mkdirSync(resourcesDir, { recursive: true });
// asar.createPackage returns a Promise — await it before removing staging.
function buildAsar() {
  return new Promise((resolve, reject) => {
    asarUtil.createPackage(staging, path.join(resourcesDir, "app.asar"), (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

// ---- 4. Bundle backend as extraResources/backend ----
log("copying packaged backend -> resources/backend...");
copyDir(BACKEND, path.join(resourcesDir, "backend"));

// ---- 5. Rename electron.exe -> DexForge.exe ----
log("renaming electron.exe -> DexForge.exe...");
fs.renameSync(
  path.join(OUT, "electron.exe"),
  path.join(OUT, "DexForge.exe")
);

// ---- 6. Run ----
(async () => {
  await buildAsar();
  rmrf(staging);

  // ---- 7. Summary ----
  const totalBytes = (function dirSize(p) {
    let n = 0;
    for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
      const full = path.join(p, entry.name);
      if (entry.isDirectory()) n += dirSize(full);
      else n += fs.statSync(full).size;
    }
    return n;
  })(OUT);

  log(`done.`);
  log(`  output:   ${OUT}`);
  log(`  size:     ${(totalBytes / 1024 / 1024).toFixed(0)} MB`);
  log(`  launch:   ${path.join(OUT, "DexForge.exe")}`);
})().catch((e) => {
  console.error("[pack] FAILED:", e);
  process.exit(1);
});
