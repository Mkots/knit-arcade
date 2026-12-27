import { createHash, randomUUID } from "node:crypto";

import { type EmailKind, queueEmail } from "@knit-arcade/api/identity/email-queue";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { startProxy } from "../proxy.ts";
import { readMessages, waitForMessage } from "./mailbox.ts";
import {
  createEmail,
  registerPlayer,
  startIdentity,
  startStores,
  WEB_ORIGIN,
} from "./start-identity.ts";

const MINUTE_MS = 60_000;

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let smtp: URL;
let mailbox: string;

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  smtp = new URL(urls.smtp);
  mailbox = urls.mailbox;
});

afterAll(async () => {
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

/** An address at which the mail server is down, until the test starts the way to it. */
async function findClosedAddress(): Promise<{
  url: string;
  open: () => ReturnType<typeof startProxy>;
}> {
  const proxy = await startProxy(smtp);
  const { port } = proxy;
  await proxy[Symbol.asyncDispose]();
  return { url: `smtp://127.0.0.1:${port}`, open: () => startProxy(smtp, port) };
}

function readRows({ database }: Awaited<ReturnType<typeof startIdentity>>, kind: EmailKind) {
  return database
    .selectFrom("platform.email_message")
    .select(["state", "recipient", "attempts", "next_attempt_at"])
    .where("kind", "=", kind)
    .execute();
}

// [test:player-identity/fr-015#1]
describe("A registration while the mail server is down", () => {
  it("answers, and the email follows, also after a restart", async () => {
    const address = await findClosedAddress();
    const before = await startIdentity({ stores, smtpUrl: address.url });
    const { email } = await registerPlayer(before);
    await vi.waitFor(() => expect(before.logs()).toContain("email not accepted"));
    expect(await readRows(before, "confirm")).toMatchObject([
      { state: "waiting", recipient: email },
    ]);
    await before[Symbol.asyncDispose]();

    await using proxy = await address.open();
    await using after = await startIdentity({ stores, smtpUrl: address.url });
    const message = await waitForMessage(mailbox, email, () => after.advance(1000));
    expect(proxy.lastSent()).toBeDefined();
    expect(message.From.Address).toBe("arcade@knit-arcade.example");
    expect(message.To).toMatchObject([{ Address: email }]);
    expect(message.Subject).toBe("Confirm your address for Knit Arcade");

    // The link is in both forms, and its secret is only stored as a hash.
    const [link = "", token = ""] =
      /https:\/\/knit-arcade\.example\/confirm-email#token=([\w-]{43})/.exec(message.Text) ?? [];
    expect(message.HTML).toContain(`href="${link}"`);
    const stored = await after.database
      .selectFrom("platform.email_link")
      .select(["purpose", "email_key", "created_at", "expires_at"])
      .where("token_hash", "=", createHash("sha256").update(token).digest())
      .execute();
    expect(stored).toEqual([
      {
        purpose: "confirm",
        email_key: email,
        created_at: expect.any(Date),
        expires_at: expect.any(Date),
      },
    ]);
    // The time of the link runs from the sending on, and not from the registration.
    const [created = 0, expires = 0] = [stored[0]?.created_at, stored[0]?.expires_at].map(Number);
    expect(created).toBeGreaterThan(before.now().getTime());
    expect(expires - created).toBe(24 * 60 * MINUTE_MS);
    await vi.waitFor(async () => expect(await readRows(after, "confirm")).toEqual([]));
    expect(await readMessages(mailbox, email)).toHaveLength(1);
    for (const secret of [email, token]) {
      expect(before.logs() + after.logs()).not.toContain(secret);
    }
  });
});

// [test:player-identity/fr-015-outage#1]
it("gives up the email for a reset after 60 minutes, and tells the operator without the address", async () => {
  const address = await findClosedAddress();
  await using platform = await startIdentity({ stores, smtpUrl: address.url });
  const { email } = await registerPlayer(platform);
  await platform.database
    .transaction()
    .execute((tx) => queueEmail(tx, { kind: "reset", recipient: email, now: platform.now() }));
  // The attempt has to be over. One under way would wait for the new time, which then stands still.
  let before = 0;
  await vi.waitFor(
    async () => {
      const [row] = await readRows(platform, "reset");
      expect(row?.attempts).toBeGreaterThan(0);
      // While an attempt runs, nobody else may take the message for a whole minute.
      const waits = Number(row?.next_attempt_at) - platform.now().getTime();
      expect(waits).toBeLessThan(MINUTE_MS);
      before = row?.attempts ?? 0;
    },
    { timeout: 20_000 },
  );
  platform.advance(60 * MINUTE_MS - 1);
  await vi.waitFor(
    async () => {
      const [row] = await readRows(platform, "reset");
      expect(row).toMatchObject({ state: "waiting", recipient: email });
      expect(row?.attempts).toBeGreaterThan(before);
    },
    { timeout: 20_000 },
  );

  platform.advance(MINUTE_MS + 1);
  await vi.waitFor(() => expect(platform.logs()).toContain("email given up"), { timeout: 20_000 });
  expect(await readRows(platform, "reset")).toMatchObject([{ state: "given_up", recipient: null }]);
  expect(platform.logs()).toContain("reported Error: An email of the kind reset was given up");
  expect(platform.logs()).not.toContain(email);

  await using proxy = await address.open();
  // The message of the registration still arrives, so this one would have arrived as well.
  await waitForMessage(mailbox, email, () => platform.advance(1000));
  expect(proxy.lastSent()).toBeDefined();
  // The mailbox has it before the platform knows. Without the answer, the row would wait for the next test.
  await vi.waitFor(async () => expect(await readRows(platform, "confirm")).toEqual([]));
  const subjects = (await readMessages(mailbox, email)).map(({ Subject }) => Subject);
  expect(subjects).toEqual(["Confirm your address for Knit Arcade"]);
});

describe("An email", () => {
  it("is not sent without a reason", async () => {
    await using platform = await startIdentity({ stores, smtpUrl: smtp.href });
    const { email } = await registerPlayer(platform);
    await waitForMessage(mailbox, email);
    const stranger = createEmail();
    const { id } = await platform.database
      .updateTable("platform.account")
      .set({ email_confirmed_at: platform.now() })
      .where("email_key", "=", email)
      .returning("id")
      .executeTakeFirstOrThrow();
    const now = platform.now();
    await platform.database.transaction().execute(async (tx) => {
      // There is no such account, the address is confirmed already, and the change was cancelled.
      await queueEmail(tx, { kind: "reset", recipient: stranger, now });
      await queueEmail(tx, { kind: "confirm", accountId: id, recipient: email, now });
      const change = { accountId: id, recipient: stranger, changeId: randomUUID(), now };
      await queueEmail(tx, { kind: "change", ...change });
    });
    await vi.waitFor(
      async () => {
        for (const kind of ["reset", "confirm", "change"] as const) {
          const waiting = (await readRows(platform, kind)).filter(
            ({ state }) => state === "waiting",
          );
          expect(waiting).toEqual([]);
        }
      },
      { timeout: 20_000 },
    );
    expect(await readMessages(mailbox, stranger)).toEqual([]);
    expect(await readMessages(mailbox, email)).toHaveLength(1);
  });

  it("has the link of its kind", async () => {
    await using platform = await startIdentity({ stores, smtpUrl: smtp.href });
    const { email } = await registerPlayer(platform);
    const { id } = await platform.database
      .selectFrom("platform.account")
      .select("id")
      .where("email_key", "=", email)
      .executeTakeFirstOrThrow();
    await waitForMessage(mailbox, email);
    const [changed, notified] = [createEmail(), createEmail()];
    const changeId = randomUUID();
    const now = platform.now();
    await platform.database.transaction().execute(async (tx) => {
      await tx
        .insertInto("platform.email_change")
        .values({
          id: changeId,
          account_id: id,
          email: changed,
          email_key: changed,
          requested_at: now,
        })
        .execute();
      await queueEmail(tx, { kind: "change", accountId: id, recipient: changed, changeId, now });
      await queueEmail(tx, { kind: "change_notice", accountId: id, recipient: notified, now });
      await queueEmail(tx, { kind: "reset", recipient: email.toUpperCase(), now });
    });
    expect((await waitForMessage(mailbox, changed)).Text).toContain(
      `${WEB_ORIGIN}/confirm-email#token=`,
    );
    expect((await waitForMessage(mailbox, notified)).Text).not.toContain("#token=");
    await vi.waitFor(async () => {
      const texts = (await readMessages(mailbox, email)).map(({ Text }) => Text).join();
      expect(texts).toContain(`${WEB_ORIGIN}/reset-password#token=`);
    });
  });
});
