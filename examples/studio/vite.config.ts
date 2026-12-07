import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  build: {
    rollupOptions: {
      input: {
        studio: fileURLToPath(new URL("index.html", import.meta.url)),
        sandbox: fileURLToPath(new URL("sandbox.html", import.meta.url)),
        document: fileURLToPath(new URL("browser-document.html", import.meta.url)),
      },
    },
  },
});
