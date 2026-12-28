import { MAILBOX, WEB } from "@knit-arcade/browser/addresses";
import { expect } from "@playwright/test";
import { z } from "zod";

const listSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({ Text: z.string() });

/** Waits for the latest email with a link to a page, and returns the link as the player would open it. */
export async function waitForLink(
  address: string,
  page: "/reset-password" | "/confirm-email",
): Promise<string> {
  const link = new RegExp(`${WEB}${page}#token=[\\w-]{43}`);
  let found: string | undefined;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${address}"`);
        const list = await fetch(`${MAILBOX}/api/v1/search?query=${query}`);
        for (const { ID } of listSchema.parse(await list.json()).messages) {
          const message = await fetch(`${MAILBOX}/api/v1/message/${ID}`);
          found ??= link.exec(messageSchema.parse(await message.json()).Text)?.[0];
        }
        return found;
      },
      { message: `An email with a link to ${page}`, timeout: 20_000 },
    )
    .toBeDefined();
  return found ?? "";
}
