import { createServerFn } from "@tanstack/react-start";

import { readWebConfig } from "../../config.server.ts";

/** The address of the API is known at run time, so a build fits every environment. */
export const getApiUrl = createServerFn({ method: "GET" }).handler(() => readWebConfig().apiUrl);
