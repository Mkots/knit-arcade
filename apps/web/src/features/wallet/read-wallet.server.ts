import { type Wallet, walletSchema } from "@knit-arcade/contracts";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";

const TIMEOUT_MS = 1000;

/** The wallet of the player of the page that is being rendered. A page never waits long for it, and the browser asks for what is missing. */
export async function readWalletOnServer(): Promise<Wallet | undefined> {
  try {
    return await askForPlayer("/wallet", { schema: walletSchema, timeoutMs: TIMEOUT_MS });
  } catch {
    return undefined;
  }
}
