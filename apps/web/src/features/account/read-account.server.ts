import { type AccountState, accountStateSchema } from "@knit-arcade/contracts";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";

/** Reads the player of the page that is being rendered. Rejects if the platform does not answer. */
export async function readAccountOnServer(): Promise<AccountState["account"]> {
  const state = await askForPlayer("/account", { schema: accountStateSchema });
  return state?.account ?? null;
}
