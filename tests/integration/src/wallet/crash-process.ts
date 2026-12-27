import { createWallet } from "@knit-arcade/api/wallet";
import { createDatabase } from "@knit-arcade/database";
import { z } from "zod";

import { describeStake } from "./fixture.ts";

// A process of its own that is ended after its debit, as running out of memory would end it.
const { DATABASE_URL, ACCOUNT_ID, KEY } = z
  .object({ DATABASE_URL: z.string(), ACCOUNT_ID: z.string(), KEY: z.string() })
  .parse(process.env);

const database = createDatabase({ url: DATABASE_URL, onError: () => {} });
const wallet = createWallet({ clock: () => new Date(), names: {} });

await database.transaction().execute(async (tx) => {
  const { balancesAfter } = await wallet.post(tx, describeStake(ACCOUNT_ID, 50, KEY));
  process.stdout.write(JSON.stringify(balancesAfter), () => process.kill(process.pid, "SIGKILL"));
  await new Promise(() => {});
});
