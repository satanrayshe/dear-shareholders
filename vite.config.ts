import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Two entries: the filing desk (index.html) and the small script that adds the
// interactive parts to server-rendered report pages. Names are stable because
// the report function links to them by path.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "web") } },
  build: {
    outDir: "dist",
    cssCodeSplit: false,
    rollupOptions: {
      input: {
        home: path.resolve(import.meta.dirname, "index.html"),
        report: path.resolve(import.meta.dirname, "web/report.tsx"),
      },
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
