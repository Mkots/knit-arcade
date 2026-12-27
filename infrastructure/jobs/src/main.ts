import { queryPlatform } from "./platform.ts";
import { checkRestoration, restoreProduction } from "./restore.ts";
import { backUpNow, readProblem, runSchedule } from "./schedule.ts";
import { readRestoration, readSettings } from "./settings.ts";
import { reportVisits } from "./web-vitals.ts";

/** The commands of the image. Each one prints one line of JSON, which the operation shows. */
async function main([command, name = "", target]: readonly string[]): Promise<unknown> {
  if (command === "health") {
    const problem = await readProblem();
    if (problem !== undefined) throw new Error(problem);
    return { healthy: true };
  }
  if (command === "web-vitals") return reportVisits(queryPlatform, new Date());
  const settings = readSettings(process.env);
  if (command === "schedule") return runSchedule(settings);
  if (command === "backup") return { backup: await backUpNow(settings) };
  if (command === "restore" && target === "isolated") return checkRestoration(settings, name);
  if (command === "restore" && target === "production") {
    return restoreProduction(settings, name, readRestoration(process.env));
  }
  throw new Error(
    "Use schedule, health, backup, web-vitals, or restore <backup> isolated|production",
  );
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2))));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
