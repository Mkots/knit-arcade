import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { readWebConfig } from "./src/config.server.ts";

/** The first versions with `light-dark()`. For older ones, the build would replace it by variables for each element. */
const CSS_TARGET = ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"];

export default defineConfig(({ command }) => {
  // The development server loads the application at the first request, which is too late to refuse a start.
  if (command === "serve") readWebConfig();
  return {
    // The build of a release takes the maps out. Nothing in the files refers to them.
    build: { cssTarget: CSS_TARGET },
    environments: { client: { build: { sourcemap: "hidden" } } },
    server: { port: 3000, strictPort: true },
    plugins: [tailwindcss(), tanstackStart(), react()],
  };
});
