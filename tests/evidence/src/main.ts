import { parseArgs } from "node:util";

import { run } from "@knit-arcade/operations";

import { judgeLayers } from "./evidence.ts";

const { values } = parseArgs({ options: { commit: { type: "string", default: "HEAD" } } });
const options = ["rev-parse", "--verify", "--end-of-options", `${values.commit}^{commit}`];
const commit = await run("git", options);

const layers = await judgeLayers(commit, { directory: "reports/quality", run });
for (const { state, title, reason } of layers) {
  console.log(`${state.padEnd(8)}  ${title}: ${reason}`);
}
if (layers.some(({ state }) => state !== "passed")) process.exitCode = 1;
