import { readdir } from "node:fs/promises";

import { checkRecipe } from "./build.ts";
import { insertImage, KNOWN_APPLICATIONS, readDefinition } from "./inventory.ts";
import type { Run } from "./run.ts";
import { addTask } from "./tasks.ts";

const ACTIONLINT =
  "rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667";

/** Checks the definitions that the tests do not start. Needs Docker, and nothing of production. */
// [impl:production-infrastructure/fr-038#1]
export async function validate(run: Run, report: (line: string) => void): Promise<void> {
  for (const application of KNOWN_APPLICATIONS) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the messages of one tool after the other
    await checkRecipe(application, run);
    report(`image ${application}: ok`);
  }
  const files = await readdir(new URL("../../stacks/", import.meta.url));
  for (const file of files.toSorted()) {
    /* oxlint-disable eslint/no-await-in-loop -- as above */
    const definition = await readDefinition(file);
    await checkStack(file === "task.yaml" ? await completeTask(definition) : definition, run);
    /* oxlint-enable eslint/no-await-in-loop */
    report(`stack ${file}: ok`);
  }
  const mount = `--volume=${process.cwd()}:/repository:ro`;
  const options = ["run", "--rm", "--network=none", mount, "--workdir=/repository", ACTIONLINT];
  await run("docker", [...options, "-color"]);
  report("workflows: ok");
}

/** The task is only valid inside of the stack that it is added to. */
async function completeTask(task: string): Promise<string> {
  const jobs = insertImage(await readDefinition("jobs.yaml"), "jobs");
  // The command that gets every setting of the task.
  return addTask(jobs, task, ["restore", "production"]);
}

async function checkStack(definition: string, run: Run): Promise<void> {
  // Compose refuses a missing credential, but not one that is wrong.
  const names = [...definition.matchAll(/\$\{(\w+)/g)].map(([, name = ""]) => name);
  const environment = Object.fromEntries(names.map((name) => [name, "unknown"]));
  const options = ["compose", "--project-name=validation", "--file=-", "config", "--quiet"];
  await run("docker", options, { input: definition, environment });
}
