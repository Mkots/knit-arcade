import { basename } from "node:path";

import { BaseSequencer, type TestSpecification } from "vitest/node";

/**
 * What each file costs a runner of GitHub in seconds, from the summary of the infrastructure tests. The recovery starts two
 * servers with all services, so it counts more than it takes and has a runner almost for itself. A wrong number only makes a run slower. A file that is
 * missing here runs nevertheless.
 */
const SECONDS: Readonly<Record<string, number>> = {
  recovery: 210,
  "game-server": 170,
  backup: 125,
  deploy: 123,
  restore: 118,
  "return-api": 117,
  rollback: 110,
  bootstrap: 102,
  "return-untagged": 100,
  "return-web": 98,
  "without-store": 90,
  static: 50,
  "update-stack": 35,
  errors: 12,
  commands: 11,
};
const OTHERS = 10;

const estimate = (path: string) => SECONDS[basename(path, ".test.ts")] ?? OTHERS;

/** Gives the longest file to the runner that has the least work so far, so every file belongs to exactly one runner. */
// [impl:fast-verification/fr-001#1]
export function divide(paths: readonly string[], count: number): string[][] {
  const runners = Array.from({ length: count }, () => ({ paths: [] as string[], seconds: 0 }));
  const sorted = paths.toSorted((a, b) => estimate(b) - estimate(a) || (a < b ? -1 : 1));
  for (const path of sorted) {
    const [runner] = runners.toSorted((a, b) => a.seconds - b.seconds);
    runner?.paths.push(path);
    if (runner) runner.seconds += estimate(path);
  }
  return runners.map((runner) => runner.paths);
}

/** Divides the files between runners by their duration, and starts the longest one first on each. */
export class Schedule extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index = 1, count = 1 } = this.ctx.config.shard ?? {};
    const paths = divide(
      files.map(({ moduleId }) => moduleId),
      count,
    )[index - 1];
    return files.filter(({ moduleId }) => paths?.includes(moduleId));
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return files.toSorted((a, b) => estimate(b.moduleId) - estimate(a.moduleId));
  }
}
