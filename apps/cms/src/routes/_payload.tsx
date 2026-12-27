import { payloadLayoutRoute } from "@payloadcms/tanstack-start/client";
import { createFileRoute } from "@tanstack/react-router";

import { getLayoutDataFn, serverFunctionHandler } from "./_payload/server.functions.ts";

const { component: Layout, loader } = payloadLayoutRoute({
  load: getLayoutDataFn,
  serverFunction: serverFunctionHandler,
});

export const Route = createFileRoute("/_payload")({ component: () => <Layout />, loader });
