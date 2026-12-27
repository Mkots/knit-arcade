import { createBaseApp } from "./app.ts";
import {
  type AdministrationOptions,
  createAdministrationRoutes,
} from "./modules/administration/index.ts";

interface InternalOptions extends AdministrationOptions {
  readonly reportError: (error: unknown, requestId: string) => void;
}

/** The second listener. Its paths do not exist on the public one, and each group has a proof of its own. */
export function createInternalApp({
  reportError,
  ...administration
}: InternalOptions): ReturnType<typeof createBaseApp> {
  const app = createBaseApp({ logger: administration.logger, reportError });
  app.route("/internal/v1", createAdministrationRoutes(administration));
  return app;
}
