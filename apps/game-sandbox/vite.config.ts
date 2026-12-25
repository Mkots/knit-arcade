import { defineConfig } from "vite";

const port = 4100;

// Vite puts variables with this prefix into the build. A deployment sets its own platform.
process.env["VITE_TRUSTED_HOST_ORIGINS"] ??= "http://localhost:3000";

// The identifier of a source map is added after the build and depends on comments as well, but the name of a file does not. So a
// release gives its files names of their own, because a name must never have two contents.
const { VITE_RELEASE: release } = process.env;

export default defineConfig({
  plugins: [{ name: "release-in-names", augmentChunkHash: () => release }],
  // The build of a release takes the maps out. Nothing in the files refers to them.
  build: { sourcemap: "hidden" },
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
});
