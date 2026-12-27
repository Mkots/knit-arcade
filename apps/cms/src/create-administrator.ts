import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import { createFirstAdministrator, readSettings, startCms } from "./index.ts";

// The command of the operator for the first administrator. Everybody else is invited in the CMS.
const { values } = parseArgs({ options: { name: { type: "string" }, email: { type: "string" } } });
const terminal = createInterface({ input: stdin, output: stdout });
const name = values.name ?? (await terminal.question("Name: "));
const email = values.email ?? (await terminal.question("Email address: "));
terminal.close();

const settings = readSettings(process.env);
const cms = await startCms({ settings });
try {
  const link = await createFirstAdministrator(cms.payload, {
    name,
    email,
    origin: settings.origin,
  });
  if (link === undefined) {
    console.error("An administrator exists already. Use the CMS to invite others.");
    process.exitCode = 1;
  } else console.info(`Set the password within 24 hours:\n${link}`);
} finally {
  await cms.stop();
}
