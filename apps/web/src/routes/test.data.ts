import { createFileRoute } from "@tanstack/react-router";

import { readWebConfig } from "../config.server.ts";

const missing = (): Response => new Response(null, { status: 404 });

/** Stands for the backend behind the sections and actions of `/test/parts`. The tests replace its answers. */
export const Route = createFileRoute("/test/data")({
  server: {
    handlers: {
      GET: () => (readWebConfig().testPages ? Response.json({ stitches: [1250, 300] }) : missing()),
      POST: () => (readWebConfig().testPages ? Response.json({}) : missing()),
    },
  },
});
