import { defineConfig } from "vite";

const port = 4101;

// Vite puts variables with this prefix into the build. A deployment sets its own platform.
process.env["VITE_TRUSTED_HOST_ORIGINS"] ??= "http://localhost:3000";

export default defineConfig({
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
  // The engine is one file, and it only changes with its version.
  build: { chunkSizeWarningLimit: 2000 },
});
