import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import { describeStake, startWallet } from "./fixture.ts";

const PROCESS = fileURLToPath(new URL("./crash-process.ts", import.meta.url));

// [test:wallet/fr-006-crash#1]
it("leaves nothing if the process stops after the debit and before the commit", async () => {
  await using platform = await startWallet();
  const player = await platform.createPlayer();
  const entry = describeStake(player, 50);
  const child = spawn(process.execPath, [PROCESS], {
    env: { DATABASE_URL: platform.url, ACCOUNT_ID: player, KEY: entry.key },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [output] = await Promise.all([text(child.stdout), once(child, "close")]);
  expect(child.signalCode).toBe("SIGKILL");
  // The debit had happened inside of the transaction.
  expect(JSON.parse(output)).toEqual({ beads: 950 });

  expect(await platform.balances(player)).toMatchObject({ beads: 1000 });
  expect(await platform.readLedger(player)).toHaveLength(1);
  expect(await platform.post(entry)).toMatchObject({ replayed: false });
  expect(await platform.post(entry)).toMatchObject({ replayed: true });
  expect(await platform.balances(player)).toMatchObject({ beads: 950 });
});
