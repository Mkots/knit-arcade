import { fileURLToPath } from "node:url";

import { withPayload } from "@payloadcms/tanstack-start";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import rsc from "@vitejs/plugin-rsc";
import { defineConfig } from "vite";

export default defineConfig(
  withPayload(
    ({ pluginOptions }) => ({
      server: { port: 3003, strictPort: true },
      plugins: [
        rsc(pluginOptions.rsc),
        tanstackStart(pluginOptions.tanstackStart),
        react(pluginOptions.react),
      ],
    }),
    {
      payloadConfigPath: fileURLToPath(new URL("src/payload.config.ts", import.meta.url)),
      routesDirectory: "routes",
    },
  ),
);
