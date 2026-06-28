import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy API calls to the FastAPI backend so the SPA avoids CORS in dev.
    // For POST-SSE we must disable the proxy's response buffer so tokens flush live.
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
        // Streaming (SSE) endpoints must pass through unbuffered.
        selfHandleResponse: false,
        ws: false,
      },
    },
  },
});
