import { createFileRoute } from "@tanstack/react-router";

/** Only says that this process answers, whatever happens behind it. */
export const Route = createFileRoute("/live")({
  server: { handlers: { GET: () => new Response("ok\n") } },
});
