import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En desarrollo, /api y /mcp van al Worker local (wrangler dev en 8787).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8787", "/mcp": "http://127.0.0.1:8787" } },
  build: { target: "es2022", chunkSizeWarningLimit: 700 },
});
