import { randomUUID } from "node:crypto";

import { exchangeParticipant } from "@knit-arcade/api/exchange";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startExchange, type TestExchange } from "./exchange-support.ts";

let platform: TestExchange;
beforeAll(async () => {
  platform = await startExchange();
});
afterAll(() => platform[Symbol.asyncDispose]());

it("forgets the exchanges of a deleted account, and keeps the ledger and everybody else", async () => {
  const [player, other] = [
    await platform.createPlayerWithStitches(1000),
    await platform.createPlayerWithStitches(1000),
  ];
  const key = randomUUID();
  await platform.exchange(player, 300, { key });
  await platform.exchange(other, 300, { key });
  const ledger = await platform.readLedger(player);
  await platform.run((tx) => exchangeParticipant.closeAccount(tx, player));
  expect(await platform.readExchanges(player)).toEqual([]);
  expect(await platform.readLedger(player)).toEqual(ledger);
  expect(await platform.exchange(other, 300, { key })).toMatchObject({ isRepetition: true });
});
