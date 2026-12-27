import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { readWebConfig } from "./src/config.server.ts";

/** The first versions with `light-dark()`. For older ones, the build would replace it by variables for each element. */
const CSS_TARGET = ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"];

/** What each route loads on its own. By default, what a page shows while it waits would be in the first script of all pages. */
const SPLIT_PARTS = [
  ["component" as const, "pendingComponent" as const],
  ["errorComponent" as const],
  ["notFoundComponent" as const],
];

const JSON_SCHEMA_MODULES = /\/zod\/v4\/core\/(?:json-schema-processors|to-json-schema)\.js$/;
const EXPORTS = /^export (?:const|function|\{ \w+ as) (\w+)/gm;

/**
 * Every schema of Zod can describe itself as JSON Schema, so a bundler cannot leave out that part on its own. Only the
 * API uses it. In the browser, it would be a part of the first script of every page.
 */
function leaveOutJsonSchemas(): Plugin {
  return {
    name: "leave-out-json-schemas",
    applyToEnvironment: ({ name }) => name === "client",
    transform: {
      filter: { id: JSON_SCHEMA_MODULES },
      handler: (code) => ({
        code: [
          "const absent = () => () => { throw new Error('The browser has no JSON schemas'); };",
          ...[...code.matchAll(EXPORTS)].map(([, name]) => `export { absent as ${name} };`),
        ].join("\n"),
        map: null,
      }),
    },
  };
}

export default defineConfig(({ command }) => {
  // The development server loads the application at the first request, which is too late to refuse a start.
  if (command === "serve") readWebConfig();
  return {
    // The build of a release takes the maps out. Nothing in the files refers to them.
    build: { cssTarget: CSS_TARGET },
    environments: { client: { build: { sourcemap: "hidden" } } },
    server: { port: 3000, strictPort: true },
    plugins: [
      tailwindcss(),
      tanstackStart({ router: { codeSplittingOptions: { defaultBehavior: SPLIT_PARTS } } }),
      react(),
      leaveOutJsonSchemas(),
    ],
  };
});
