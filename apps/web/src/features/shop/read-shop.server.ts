import { type Inventory, inventorySchema, type Shop, shopSchema } from "@knit-arcade/contracts";

import { askForPlayer, askForVisitor } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";

const TIMEOUT_MS = 1000;

/** The shop for the visitor of the page that is being rendered. A page never waits long, and the browser asks for what is missing. */
export async function readShopOnServer(language: Language): Promise<Shop | undefined> {
  try {
    return await askForVisitor(`/shop?locale=${language}`, {
      schema: shopSchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}

export async function readCollectionOnServer(language: Language): Promise<Inventory | undefined> {
  try {
    return await askForPlayer(`/inventory?locale=${language}`, {
      schema: inventorySchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}
