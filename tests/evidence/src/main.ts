import { parseArgs } from "node:util";

import { run } from "@knit-arcade/operations/run";

import { judgeLayers } from "./evidence.ts";

const { values } = parseArgs({ options: { commit: { type: "string", default: "HEAD" } } });
const options = ["rev-parse", "--verify", "--end-of-options", `${values.commit}^{commit}`];
const commit = await run("git", options);

const layers = await judgeLayers(commit, { directory: "reports/quality", run });
for (const { state, title, reason, isNeeded } of layers) {
  const note = isNeeded || state === "passed" ? "" : ". No release needs it, the owner decides";
  console.log(`${state.padEnd(8)}  ${title}: ${reason}${note}`);
}
// What only the owner starts informs, and never blocks.
if (layers.some(({ state, isNeeded }) => isNeeded && state !== "passed")) process.exitCode = 1;
