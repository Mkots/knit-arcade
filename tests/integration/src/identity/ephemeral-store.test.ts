import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { PASSWORD, registerPlayer, startIdentity, startStores } from "./start-identity.ts";

// [test:player-identity/sc-004#1]
it("keeps players signed in and lets others sign in without the ephemeral store", async () => {
  await using stores = await startStores();
  const valkey = await startValkey();
  await using platform = await startIdentity({ stores, valkeyUrl: getValkeyUrl(valkey) });
  const signedIn = await registerPlayer(platform);
  const other = await registerPlayer(platform);

  const expectBoth = async () => {
    const state = await platform.send("GET", "/v1/account", { token: signedIn.token });
    expect(state.body).toMatchObject({ account: { email: signedIn.email } });
    const answer = await platform.send("POST", "/v1/auth/sign-in", {
      body: { email: other.email, password: PASSWORD },
    });
    expect(answer.status).toBe(200);
    const next = await platform.send("GET", "/v1/account", { token: answer.token });
    expect(next.body).toMatchObject({ account: { email: other.email } });
  };
  await valkey.exec(["valkey-cli", "FLUSHALL"]);
  await expectBoth();
  await valkey.stop();
  await expectBoth();
});
