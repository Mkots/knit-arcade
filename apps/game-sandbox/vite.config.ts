import { defineConfig } from "vite";

const port = 4100;

// Vite puts variables with this prefix into the build. A deployment sets its own platform.
process.env["VITE_TRUSTED_HOST_ORIGINS"] ??= "http://localhost:3000";

export default defineConfig({
  // The build of a release takes the maps out. Nothing in the files refers to them.
  build: { sourcemap: "hidden" },
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
});
