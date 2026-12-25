import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { readWebConfig } from "./src/config.server.ts";

export default defineConfig(({ command }) => {
  // The development server loads the application at the first request, which is too late to refuse a start.
  if (command === "serve") readWebConfig();
  return {
    // The build of a release takes the maps out. Nothing in the files refers to them.
    environments: { client: { build: { sourcemap: "hidden" } } },
    server: { port: 3000, strictPort: true },
    plugins: [tailwindcss(), tanstackStart(), react()],
  };
});
