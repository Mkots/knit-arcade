import { createHash, randomBytes } from "node:crypto";

import { TOKEN_PREFIX } from "@knit-arcade/contracts";

const RANDOM_BYTES = 32;
const HEADER = new RegExp(`^Bearer +(${TOKEN_PREFIX}[\\w-]{43})$`, "i");

export const createValue = (): string =>
  TOKEN_PREFIX + randomBytes(RANDOM_BYTES).toString("base64url");

export const hashValue = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

/** The value in the header `Authorization`, which is the only place for it. */
export const readValue = (headers: Headers): string | undefined =>
  HEADER.exec(headers.get("authorization") ?? "")?.[1];
