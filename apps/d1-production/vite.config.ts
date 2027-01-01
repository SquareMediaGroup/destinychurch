import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Two pages: the app's window, and the page photographers open on a phone,
// which the computer that runs the clock serves (crates/engine/src/node.rs).
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1440, strictPort: true, watch: { ignored: ["**/target/**", "**/src-tauri/**", "**/crates/**"] } },
  // Plain CSS. Set so Vite doesn't pick up the website's Tailwind config.
  css: { postcss: {} },
  build: {
    target: ["safari15", "chrome109"],
    rollupOptions: { input: { main: here("./index.html"), phone: here("./phone.html") } },
  },
});
