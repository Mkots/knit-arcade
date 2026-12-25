import { createBackup } from "./backup.ts";
import { checkRestoration, restoreProduction } from "./restore.ts";
import { readProblem, runSchedule } from "./schedule.ts";
import { readRestoration, readSettings } from "./settings.ts";

/** The commands of the image. Each one prints one line of JSON, which the operation shows. */
async function main([command, name = "", target]: readonly string[]): Promise<unknown> {
  if (command === "health") {
    const problem = await readProblem();
    if (problem !== undefined) throw new Error(problem);
    return { healthy: true };
  }
  const settings = readSettings(process.env);
  if (command === "schedule") return runSchedule(settings);
  if (command === "backup") return { backup: await createBackup(settings) };
  if (command === "restore" && target === "isolated") return checkRestoration(settings, name);
  if (command === "restore" && target === "production") {
    return restoreProduction(settings, name, readRestoration(process.env));
  }
  throw new Error("Use schedule, health, backup, or restore <backup> isolated|production");
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2))));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
