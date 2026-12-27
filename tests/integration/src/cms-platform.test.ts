import { randomUUID } from "node:crypto";

import { adminTransactionsSchema, foundPlayerSchema, switchesSchema } from "@knit-arcade/contracts";
import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { z } from "zod";

import {
  type Environment,
  type Person,
  readCmsAudit,
  readMessage,
  startEnvironment,
} from "./cms-support.ts";
import { readAudit } from "./platform-stand-ins.ts";

const REASON = "Lost prize after the failure of 4 January";
const player = randomUUID();
let corrector: string | null = null;
let balance = 412;

let environment: Environment;
let mara: Person;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: [],
    operations: {
      lockAccount: () => Promise.resolve("active"),
      findAccount: (_tx, search) =>
        Promise.resolve(
          "nickname" in search && search.nickname === "WoollyOtter4821"
            ? {
                accountId: player,
                state: "active",
                nickname: "WoollyOtter4821",
                email: "otter@knit-arcade.test",
                isEmailConfirmed: true,
                registeredAt: new Date("2027-01-02T10:00:00.000Z"),
                block: null,
              }
            : undefined,
        ),
      balances: () => Promise.resolve({ beads: balance, stitches: 9300 }),
      adjustBalance: (_tx, { currency, amount }) => {
        if (balance + amount < 0)
          return Promise.resolve({ status: "refused", code: "insufficient_balance" });
        balance += amount;
        const transactionId = randomUUID();
        return Promise.resolve({ status: "done", transactionId, currency, balanceAfter: balance });
      },
      transactionsForAdmin: (_tx, { kind }) =>
        Promise.resolve({
          status: "found",
          entries: [
            {
              id: randomUUID(),
              kind: kind ?? "admin_adjustment",
              key: `admin:${randomUUID()}`,
              at: "2027-01-20T09:31:00.000Z",
              currency: "beads",
              amount: 500,
              balanceAfter: 912,
              reference: { type: "command", id: randomUUID() },
              administratorId: corrector,
              reason: REASON,
            },
          ],
          next: 7,
        }),
    },
  });
  mara = await environment.signIn("Owner", "Mara");
});
afterEach(() => environment.line.set("open"));
afterAll(async () => environment[Symbol.asyncDispose]());

const adjust = async (person: Person, amount: number, key?: string) =>
  person.command(
    `/players/${player}/adjustments`,
    { currency: "beads", amount, reason: REASON },
    key,
  );

it("shows a player with what the rights of the administrator allow", async () => {
  const search = { by: "nickname", value: "WoollyOtter4821" };
  const support = await environment.signIn("Support", "Sam");
  const auditor = await environment.signIn("Auditor", "Ada");
  const forSupport = await support.write("POST", "/platform/players/search", search);
  expect(foundPlayerSchema.parse(forSupport.body)).toMatchObject({
    accountId: player,
    email: { address: "otter@knit-arcade.test", confirmed: true },
  });
  const forAuditor = await auditor.write("POST", "/platform/players/search", search);
  expect(foundPlayerSchema.parse(forAuditor.body).email).toBeUndefined();

  const nobody = await support.write("POST", "/platform/players/search", { ...search, value: "X" });
  expect([nobody.status, readMessage(nobody)]).toEqual([404, "There is no such player"]);
});

it("passes filters and pages on, and adds the name of the administrator to a correction", async () => {
  corrector = mara.id;
  const path = `/platform/players/${player}/transactions`;
  const first = await mara.read(`${path}?kind=session_payout&from=2027-01-01`);
  const { entries, next } = adminTransactionsSchema.parse(first.body);
  expect(entries).toMatchObject([{ kind: "session_payout", administratorId: mara.id }]);
  expect(first.body).toMatchObject({ administrators: { [mara.id]: "Mara" } });
  expect((await mara.read(`${path}?cursor=${next}`)).status).toBe(200);
  expect((await mara.read(`${path}?cursor=nonsense`)).status).toBe(400);
  expect((await mara.read(`${path}?from=yesterday`)).status).toBe(400);
});

it("shows the reason of a refusal, and never sends a command without a key or to a wrong target", async () => {
  const refused = await adjust(mara, -100_000);
  expect([refused.status, readMessage(refused)]).toEqual([409, `The player has ${balance} beads`]);
  const short = await mara.command(`/players/${player}/unblock`, { reason: "Too short" });
  expect(short.status).toBe(400);
  expect(readMessage(short)).toContain("reason: ");

  const before = environment.line.countRequests();
  const path = `/platform/players/${player}/unblock`;
  expect((await mara.write("POST", path, { reason: REASON })).status).toBe(400);
  expect((await mara.command("/switches/everything", { reason: REASON })).status).toBe(404);
  expect((await mara.command("/players/..%2Fswitches/block", { reason: REASON })).status).toBe(404);
  expect(environment.line.countRequests()).toBe(before);
});

it("says that the result is not known while answers are lost, and repeats without a second effect", async () => {
  const [before, key] = [balance, randomUUID()];
  const sent = environment.line.countRequests();
  environment.line.set("loses answers");
  const lost = await adjust(mara, 500, key);
  expect(lost.status).toBe(503);
  expect(environment.line.countRequests() - sent).toBe(4);
  expect(balance).toBe(before + 500);

  environment.line.set("open");
  const repeated = await adjust(mara, 500, key);
  expect(repeated.status).toBe(200);
  expect(repeated.body).toMatchObject({ balanceAfter: before + 500 });
  expect(balance).toBe(before + 500);
}, 30_000);

it("switches a part off and on, which every administrator can see", async () => {
  const editor = await environment.signIn("Editor", "Eve");
  const readShop = async () => {
    const { parts } = switchesSchema.parse((await editor.read("/platform/switches")).body);
    return parts.find(({ part }) => part === "shop");
  };
  expect(await readShop()).toMatchObject({ open: true, changedAt: null });
  const off = await mara.command("/switches/shop", { open: false, reason: REASON });
  expect(off.status).toBe(200);
  expect(await readShop()).toMatchObject({ open: false, reason: REASON });
  expect((await mara.command("/switches/shop", { open: true, reason: REASON })).status).toBe(200);
  expect(await readShop()).toMatchObject({ open: true });
});

it("records what the platform did only there, and what the CMS refused only here, without a reason", async () => {
  const paula = await environment.signIn("Support", "Paula");
  const direct = await readAudit(environment.platform.database);
  expect((await adjust(paula, 5)).status).toBe(403);
  expect(await readAudit(environment.platform.database)).toEqual(direct);
  expect(direct.map(({ administrator_name: name }) => name)).toContain("Mara");

  const entries = await readCmsAudit(mara);
  const commands = entries.filter(({ action }) => action.startsWith("command"));
  expect(commands).toEqual([
    {
      administrator: paula.id,
      name: "Paula",
      action: "command.refused",
      targetType: "player",
      targetId: player,
      result: "forbidden",
      details: { command: "adjust" },
    },
  ]);
  expect(JSON.stringify(entries)).not.toMatch(/Lost prize|Otter|otter@/);
});

it("removes entries of the CMS after 730 days, and none before", async () => {
  const { database } = environment.platform;
  const addEntry = async (age: string) => {
    const { rows } = await sql`
      insert into cms.audit_entries (id, at, action, target_type, result, details)
      values (gen_random_uuid(), now() - ${age}::interval, 'sign-in', 'administrator', 'done', '{}')
      returning id::text`.execute(database);
    return z.tuple([z.object({ id: z.string() })]).parse(rows)[0].id;
  };
  const [old, young] = [await addEntry("730 days 1 minute"), await addEntry("729 days 23 hours")];
  expect(await environment.removeOldEntries()).toBe(1);
  const { rows } = await sql<{ id: string }>`
    select id::text from cms.audit_entries where at < now() - interval '700 days'`.execute(
    database,
  );
  expect(rows).toEqual([{ id: young }]);
  expect(old).not.toBe(young);
});
