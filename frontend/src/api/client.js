/**
 * DexForge API client.
 *
 * Plain JSON helpers for tree/file reads plus a POST-driven SSE reader for the
 * two streaming endpoints (/api/decompile and /api/ai/explain).
 */

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

/** Run a normal JSON request. */
async function jsonRequest(path, { method = "GET", body, signal } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      detail = (await res.json()).detail || detail;
    } catch {
      /* keep status text */
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/**
 * Stream a POST endpoint as Server-Sent Events, invoking `onEvent(eventObj)`
 * for every parsed event. Resolves when the stream closes.
 */
async function streamPost(path, body, onEvent, { signal } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      detail = (await res.json()).detail || detail;
    } catch {
      /* keep status text */
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sep;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const evt = parseSseFrame(frame);
      if (evt) onEvent(evt);
    }
  }
  if (buffer.trim()) {
    const evt = parseSseFrame(buffer);
    if (evt) onEvent(evt);
  }
}

/** Parse one SSE frame into { event, data }. */
function parseSseFrame(frame) {
  let event = "message";
  const dataLines = [];
  for (const line of frame.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return null;
  const raw = dataLines.join("\n");
  let data = raw;
  try {
    data = JSON.parse(raw);
  } catch {
    /* leave as string */
  }
  return { event, data };
}

/** Lightweight backend health probe used to auto-toggle Mock Mode. */
async function pingBackend() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`${API_BASE.replace(/\/api$/, "")}/health`, {
      signal: ctrl.signal,
    });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

/** Upload an APK via multipart form data; returns server-side path. */
async function uploadApk(file, { signal } = {}) {
  const form = new FormData();
  form.append("file", file, file.name);
  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    body: form,
    signal,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      detail = (await res.json()).detail || detail;
    } catch {
      /* keep status text */
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const api = {
  base: API_BASE,
  getTree: (session) => jsonRequest(`/tree?session=${encodeURIComponent(session)}`),
  getFile: (path) => jsonRequest(`/file?path=${encodeURIComponent(path)}`),
  listSessions: () => jsonRequest("/sessions"),
  deleteSession: (sessionId) =>
    jsonRequest(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }),
  uploadApk,
  health: () => jsonRequest("").catch(() => null),
  streamDecompile: (apkPath, onEvent, opts) =>
    streamPost("/decompile", { apk_path: apkPath }, onEvent, opts),
  streamExplain: (payload, onEvent, opts) =>
    streamPost("/ai/explain", payload, onEvent, opts),
  pingBackend,
};
