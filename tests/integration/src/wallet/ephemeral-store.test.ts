import { randomUUID } from "node:crypto";

import { createWallet } from "@knit-arcade/api/wallet";
import { accountStateSchema } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { getValkeyUrl } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { startApi } from "../api-process.ts";
import { createEmail, findAccountId, PASSWORD, startStores } from "../identity/start-identity.ts";
import { describeStake } from "./fixture.ts";

const GATEWAY_KEY = randomUUID();

// [test:wallet/sc-003#1]
it("keeps balances, history and the right to a refill if the ephemeral store is emptied or gone", async () => {
  await using stores = await startStores();
  // The real process, as it runs in production.
  await using api = await startApi(stores.databaseUrl, getValkeyUrl(stores.valkey), {
    GATEWAY_KEY,
  });
  await using database = createDatabase({ url: stores.databaseUrl, onError: () => {} });
  const { post } = createWallet({ clock: () => new Date(), names: {} });

  const send = async (method: string, path: string, token?: string, body?: object) => {
    const headers = new Headers({
      "x-gateway-key": GATEWAY_KEY,
      "x-client-address": "10.9.8.7",
      "idempotency-key": randomUUID(),
    });
    if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
    const response = await fetch(`${api.url}${path}`, {
      method,
      headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const answer: unknown = await response.json();
    return { status: response.status, headers: response.headers, body: answer };
  };
  const createPlayer = async () => {
    const email = createEmail();
    const { headers } = await send("POST", "/v1/auth/register", undefined, {
      email,
      password: PASSWORD,
    });
    const token = headers.get("x-session-start") ?? "";
    const { body } = await send("GET", "/v1/account", token);
    expect(accountStateSchema.parse(body).account?.email).toBe(email);
    const accountId = await findAccountId(database, email);
    const stake = (amount: number) =>
      database.transaction().execute((tx) => post(tx, describeStake(accountId, amount)));
    await stake(1000);
    return { token, stake };
  };
  // One has the right to a refill, and the other one has used it.
  const [waiting, refilled] = [await createPlayer(), await createPlayer()];
  expect((await send("POST", "/v1/wallet/refill", refilled.token)).status).toBe(200);
  await refilled.stake(500);

  const read = () =>
    Promise.all(
      [waiting, refilled].flatMap(({ token }) =>
        ["/v1/wallet", "/v1/wallet/transactions"].map(
          async (path) => (await send("GET", path, token)).body,
        ),
      ),
    );
  const before = await read();
  expect(before).toMatchObject([
    { beads: 0, stitches: 0, refill: { state: "available" } },
    { items: [{ kind: "session_stake" }, { kind: "starting_grant" }] },
    { beads: 0, stitches: 0, refill: { state: "used_today" } },
    { items: [{}, { kind: "daily_refill" }, {}, {}] },
  ]);

  await stores.valkey.exec(["valkey-cli", "FLUSHALL"]);
  expect(await read()).toEqual(before);
  await stores.valkey.stop();
  expect(await read()).toEqual(before);
  expect(await send("POST", "/v1/wallet/refill", refilled.token)).toMatchObject({
    status: 409,
    body: { error: { code: "refill_used_today" } },
  });
  expect(await send("POST", "/v1/wallet/refill", waiting.token)).toMatchObject({
    status: 200,
    body: { added: 500, beads: 500 },
  });
});
