import type { Transaction } from "@knit-arcade/database";

import { createToken, hashToken } from "./sign-in-sessions.ts";

const MINUTE_MS = 60_000;

/** What a link does, where it leads, and how long it works after it was sent. */
const PURPOSES = {
  reset: { path: "/reset-password", minutes: 60 },
  confirm: { path: "/confirm-email", minutes: 24 * 60 },
  change: { path: "/confirm-email", minutes: 24 * 60 },
} as const;

type LinkPurpose = keyof typeof PURPOSES;

interface NewLink {
  readonly purpose: LinkPurpose;
  readonly accountId: string;
  readonly emailKey: string;
  readonly changeId: string | null;
  readonly now: Date;
  readonly random: (size: number) => Buffer;
  readonly webOrigin: string;
}

/** Creates a link and returns its address. The secret is in the fragment, which no server and no log ever sees. */
export async function createLink(tx: Transaction, link: NewLink): Promise<string> {
  const { path, minutes } = PURPOSES[link.purpose];
  const token = createToken(link.random);
  await tx
    .insertInto("platform.email_link")
    .values({
      token_hash: hashToken(token),
      account_id: link.accountId,
      purpose: link.purpose,
      email_key: link.emailKey,
      change_id: link.changeId,
      created_at: link.now,
      expires_at: new Date(link.now.getTime() + minutes * MINUTE_MS),
    })
    .execute();
  return `${link.webOrigin}${path}#token=${token}`;
}
