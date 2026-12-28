import { text } from "node:stream/consumers";

import { currentTokenSchema } from "@knit-arcade/contracts";
import type { Command } from "commander";
import type { z } from "zod";

import { type Client, createClient } from "../client.ts";
import { addCommand, addExamples, type Context } from "../command.ts";
import type { Environment } from "../environment.ts";
import type { Answer } from "../output.ts";
import { checkToken, readAddress, removeToken, storeToken } from "../sign-in.ts";

export function addAuthCommands(program: Command, { environment, connect, report }: Context): void {
  const auth = addCommand(program, "auth", "Sign in with an access token of the CMS");

  addExamples(
    addCommand(
      auth,
      "login",
      "Store a token after the CMS has accepted it. It is read from the terminal without showing it, or from the standard input",
    ),
    "knit-cms auth login",
    "knit-cms auth login < token.txt",
  ).action(async () => {
    const origin = readAddress(environment);
    const token = checkToken((await askToken(environment, origin)).trim(), "This");
    const client = createClient({ origin, token, fetch: environment.fetch });
    const current = await readCurrent(client);
    await storeToken(environment, origin, token);
    report(describeToken(origin, current));
    if (environment.variables["KNIT_CMS_TOKEN"])
      environment.writeError("KNIT_CMS_TOKEN is set, and wins over the stored token.\n");
  });

  addCommand(
    auth,
    "status",
    "Show whose token is used, what it may do, and when it expires",
  ).action(async () => {
    const client = await connect();
    report(describeToken(client.origin, await readCurrent(client)));
  });

  addCommand(
    auth,
    "logout",
    "Remove the stored token from this computer. It stays valid until it expires or is revoked in the CMS",
  ).action(async () => {
    const url = readAddress(environment);
    await removeToken(environment, url);
    report({ value: { url }, lines: [`No token is stored for ${url} any more`] });
  });
}

async function askToken(environment: Environment, origin: string): Promise<string> {
  return environment.isInteractive
    ? environment.askSecret(`Token for ${origin}: `)
    : text(environment.standardInput);
}

const readCurrent = async (client: Client) =>
  client.read("/access-tokens/current", currentTokenSchema);

function describeToken(url: string, current: z.infer<typeof currentTokenSchema>): Answer {
  const { name, administrator, permissions, expiresAt } = current;
  return {
    value: { ...current, url },
    lines: [
      `CMS:         ${url}`,
      `Token:       ${name}`,
      `Owner:       ${administrator.name}`,
      `Permissions: ${permissions.join(", ") || "none"}`,
      `Expires:     ${expiresAt}`,
    ],
  };
}
