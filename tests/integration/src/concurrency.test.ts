import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Arcade, startArcade } from "./properties/arcade.ts";
import { findBreaches } from "./properties/invariants.ts";
import {
  findInSource,
  findRoutesWithKey,
  OPERATIONS,
  REQUESTS,
  sendTogether,
} from "./simultaneously.ts";

/** In the middle of a month, so that the day before belongs to the same calendar. */
const START = new Date("2030-05-15T12:00:00.000Z");

let arcade: Arcade;
beforeAll(async () => {
  arcade = await startArcade();
  await arcade.startAt(START);
});
afterAll(() => arcade[Symbol.asyncDispose]());

const readKinds = async (player: string) =>
  (await arcade.readLedger(player)).map(({ kind }) => kind);

/** Without the ticket. Each answer has its own one, because it only lasts a moment. All of them name the same session. */
const describeBody = ({ body }: { readonly body: unknown }): string =>
  JSON.stringify({ ...Object(body), ticket: undefined, continueTicket: undefined });

const isSuccess = ({ status }: { readonly status: number }): boolean => status < 300;

/** What the ledger had before, or nothing for a player who does not exist yet. */
const readBefore = async (findPlayer: () => Promise<string>): Promise<string[]> => {
  const player = await findPlayer().catch(() => undefined);
  return player === undefined ? [] : readKinds(player);
};

// [test:platform-quality/fr-005#1]
describe("20 simultaneous requests", () => {
  describe.each(OPERATIONS)("for $name", (operation) => {
    const { prepare, kinds, successes, refusal } = operation;

    it("with one key have one effect, and all get its answer", async () => {
      await using stack = new AsyncDisposableStack();
      const wish = await prepare(arcade);
      stack.defer(async () => wish[Symbol.asyncDispose]?.());
      const before = await readBefore(wish.findPlayer);
      const key = randomUUID();
      const answers = await sendTogether(wish, () => key);
      expect(answers.filter((answer) => !isSuccess(answer))).toEqual([]);
      expect(new Set(answers.map(describeBody)).size).toBe(1);
      const player = await wish.findPlayer();
      expect(await readKinds(player)).toEqual([...before, ...kinds]);
      expect(await findBreaches(arcade.database, [player])).toEqual([]);
    });

    it("with different keys end as if they had come one after the other", async () => {
      await using stack = new AsyncDisposableStack();
      const wish = await prepare(arcade);
      stack.defer(async () => wish[Symbol.asyncDispose]?.());
      const before = await readBefore(wish.findPlayer);
      const answers = await sendTogether(wish, randomUUID);
      const refused = answers.filter((answer) => !isSuccess(answer));
      expect(refused).toHaveLength(refusal === undefined ? 0 : REQUESTS - successes);
      for (const { body } of refused) expect(body).toMatchObject({ error: { code: refusal } });
      const player = await wish.findPlayer();
      const effects = Array.from({ length: successes }, () => kinds).flat();
      expect(await readKinds(player)).toEqual([...before, ...effects]);
      expect(await findBreaches(arcade.database, [player])).toEqual([]);
    });
  });
});
describe("The list of operations", () => {
  it("has every route for players that demands a key", async () => {
    expect(await findRoutesWithKey()).toEqual(OPERATIONS.map(({ route }) => route).toSorted());
  });

  it("would miss neither a route that reads the header, nor one with a function that does", () => {
    const source = `
function readKey(context) {
  const key = context.req.header("idempotency-key");
  return key;
}
export function createRoutes() {
  routes.get("/things", (context) => context.json({}));
  const receive = async (context) => {
    const key = readIdempotencyKey(context);
  };
  routes.post("/things/:id/claim", (context) => receive(context));
  routes.post("/things", async (context) => {
    const key = readKey(context);
  });
  routes.delete(
    "/things/:id",
    async (context) => remove(readIdempotencyKey(context)),
  );
}`;
    expect(findInSource(source)).toEqual([
      "POST /v1/things/:id/claim",
      "POST /v1/things",
      "DELETE /v1/things/:id",
    ]);
  });
});
