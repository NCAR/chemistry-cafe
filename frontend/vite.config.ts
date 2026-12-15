import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // musica loads its WASM module with a dynamic import. Pre-bundling breaks the
  // path to the .wasm file, so Vite must serve the package as it is.
  optimizeDeps: {
    exclude: ["@ncar/musica"],
  },
  // The validation worker (src/helpers/musicaParser.worker.ts) loads musica,
  // which uses a dynamic import. Only the "es" format allows that.
  worker: {
    format: "es",
  },
});
