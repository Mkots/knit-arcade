import { redirect } from "@tanstack/react-router";

import { loadVisitor } from "./account-query.ts";

/** For the loader of a page that only a player has. A guest signs in and comes back. During a failure, the page says so itself. */
export async function requirePlayer(path: string): Promise<void> {
  const visitor = await loadVisitor();
  if (visitor.status === "known" && visitor.account === null) {
    throw redirect({ to: "/sign-in", search: { to: path } });
  }
}
