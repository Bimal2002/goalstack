// Builds the scenes, still pictures and quotes into one plain script for the phone app.
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  build: {
    lib: { entry: resolve(__dirname, "src/wallpaper/phoneBundle.ts"), name: "GSArt", formats: ["iife"], fileName: () => "art.js" },
    outDir: resolve(__dirname, "../android/focusup-app"),
    emptyOutDir: false,
    copyPublicDir: false,
    minify: true,
    target: "es2019",
  },
});
