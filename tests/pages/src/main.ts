import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { startResult } from "@knit-arcade/evidence";
import { run } from "@knit-arcade/operations/run";
import { isListed } from "@knit-arcade/web/listing";
import { PAGES } from "@knit-arcade/web/page-type";

import { DEVICES } from "./budgets.ts";
import { openLaboratory } from "./laboratory.ts";
import { REQUIRED_SCORE, scoreMachine } from "./machine.ts";
import { describeJudgement, judgePage } from "./verdict.ts";

const RUNS = 5;
const { values } = parseArgs({
  options: {
    /** Measures only this route, such as `/wallet`. The result is no evidence for a release. */
    route: { type: "string", multiple: true },
  },
});
const all = PAGES.flatMap(({ type, routes }) => routes.map((route) => ({ type, route })));
const chosen = all.filter(({ route }) => values.route?.includes(route) ?? true);
if (chosen.length === 0) throw new Error("No page has this route");

const finish = await startResult(
  { layer: "pages", size: chosen.length === all.length ? "full" : "small", seeds: [] },
  {
    directory: fileURLToPath(new URL("../../../reports/quality", import.meta.url)),
    run,
    now: () => new Date(),
  },
);

const score = scoreMachine();
const machine = {
  name: "speed of the computer",
  unit: "lists a second",
  value: score,
  limit: REQUIRED_SCORE,
  met: score >= REQUIRED_SCORE,
};
console.log(`The computer reaches ${score} points and needs ${REQUIRED_SCORE}`);
if (machine.met) {
  const judgements = await measureAll();
  const hasPassed = judgements.every(({ met }) => met);
  await finish(hasPassed ? "passed" : "failed", [machine, ...judgements]);
  if (!hasPassed) process.exitCode = 1;
} else {
  await finish("invalid", [machine]);
  process.exitCode = 1;
}

async function measureAll() {
  await using laboratory = await openLaboratory();
  const judgements = [];
  for (const { route, type } of chosen) {
    for (const device of DEVICES) {
      const runs = [];
      while (runs.length < RUNS) runs.push(await laboratory.visit(route, device));
      const found = judgePage({ page: route, type, device, isListed: isListed(route, {}), runs });
      for (const judgement of found) console.log(describeJudgement(judgement));
      judgements.push(...found);
    }
  }
  return judgements;
}
