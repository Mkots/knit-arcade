import { createServerFn } from "@tanstack/react-start";

import { readWebConfig } from "../../config.server.ts";

/** Known at run time, so a build fits every environment. */
export const getReportSettings = createServerFn({ method: "GET" }).handler(
  () => readWebConfig().reports,
);
