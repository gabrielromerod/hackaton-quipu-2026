import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Python server (visualization/serve_3d.py, default port 8766) owns the data: /api/*.json, the .glb models and the
// group previews. The dev server only proxies to it, so the React app reads exactly what the original viewer reads.
const backend = process.env.QUIPU_BACKEND ?? "http://127.0.0.1:8766";
// Models and group previews are named QU0442_KH0457.glb, QU0442_KH0457_G1015901.svg, so one prefix covers them.
const proxied = ["/api", "/QU", "/huanuco-source.png", "/palette.html", "/huanuco"];

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: { allow: [".."] }, // timeline.js is shared with the original viewer instead of being copied
    proxy: Object.fromEntries(proxied.map((path) => [path, backend])),
  },
});
