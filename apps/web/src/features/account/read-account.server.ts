import { type AccountState, accountStateSchema } from "@knit-arcade/contracts";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";

import { readWebConfig } from "../../config.server.ts";
import { forward, readClientAddress } from "../gateway/forward.server.ts";
import { readSessionToken } from "../gateway/session-cookie.server.ts";

/** Reads the player of the page that is being rendered. Rejects if the platform does not answer. */
export async function readAccountOnServer(): Promise<AccountState["account"]> {
  const request = getRequest();
  const cookie = request.headers.get("cookie");
  // Most visitors are guests, and nobody has to be asked about them.
  if (readSessionToken(cookie) === undefined) return null;
  // The page is about one person now.
  setResponseHeader("cache-control", "private, no-store");
  const question = new Request(new URL("/api/v1/account", request.url), {
    headers: { accept: "application/json", cookie: cookie ?? "" },
  });
  const response = await forward(question, readClientAddress(request), readWebConfig());
  if (!response.ok) throw new Error(`The platform answered ${response.status}`);
  return accountStateSchema.parse(await response.json()).account;
}
