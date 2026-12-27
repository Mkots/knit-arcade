import { vi } from "vitest";
import { z } from "zod";

const listSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({
  From: z.object({ Address: z.string() }),
  To: z.array(z.object({ Address: z.string() })),
  Subject: z.string(),
  Text: z.string(),
  HTML: z.string(),
});

type Message = z.output<typeof messageSchema>;

/** The messages that the mail server accepted for an address. */
export async function readMessages(mailbox: string, address: string): Promise<Message[]> {
  const search = new URL("/api/v1/search", mailbox);
  search.searchParams.set("query", `to:"${address}"`);
  const { messages } = listSchema.parse(await (await fetch(search)).json());
  return Promise.all(
    messages.map(async ({ ID }) => {
      const response = await fetch(new URL(`/api/v1/message/${ID}`, mailbox));
      return messageSchema.parse(await response.json());
    }),
  );
}

/** Waits for the first message to an address. `letTimePass` moves the clock on which a repeated attempt waits. */
export function waitForMessage(
  mailbox: string,
  address: string,
  letTimePass?: () => void,
): Promise<Message> {
  return vi.waitFor(
    async () => {
      letTimePass?.();
      const [message] = await readMessages(mailbox, address);
      if (message === undefined) throw new Error("No message has arrived");
      return message;
    },
    { timeout: 20_000, interval: 100 },
  );
}

/** Waits until an address got this many links to a page, and returns their secrets, the latest first. */
export function waitForTokens(
  mailbox: string,
  address: string,
  page: "/reset-password" | "/confirm-email",
  count = 1,
): Promise<string[]> {
  return vi.waitFor(
    async () => {
      const messages = await readMessages(mailbox, address);
      const tokens = messages.flatMap(({ Text }) => {
        const [, token] = new RegExp(`${page}#token=([\\w-]{43})`).exec(Text) ?? [];
        return token === undefined ? [] : [token];
      });
      if (tokens.length < count) throw new Error(`${tokens.length} links have arrived`);
      return tokens;
    },
    { timeout: 20_000, interval: 100 },
  );
}
