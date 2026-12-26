import {
  createStartHandler,
  defaultStreamHandler,
  defineHandlerCallback,
} from "@tanstack/react-start/server";
import { createServerEntry } from "@tanstack/react-start/server-entry";

import { readWebConfig } from "./config.server.ts";
import { startServerReports } from "./features/error-reports/server.ts";

// An invalid configuration stops the server here, and not at the first request.
const { reports } = readWebConfig();
startServerReports(reports);

const fetch = createStartHandler(
  defineHandlerCallback((context) => {
    // The router shows the page for errors and says nothing about the cause.
    for (const { status, error } of context.router.state.matches) {
      if (status === "error") console.error("Error while loading a page", error);
    }
    // No page may cover the platform with something else.
    context.responseHeaders.set("content-security-policy", "frame-ancestors 'none'");
    return defaultStreamHandler(context);
  }),
);

export default createServerEntry({ fetch });
