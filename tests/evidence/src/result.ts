import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { availableParallelism, cpus, totalmem } from "node:os";
import { join } from "node:path";

import type { Run } from "@knit-arcade/operations";
import { z } from "zod";

import { HEAVY_LAYERS, type HeavyLayer } from "./layers.ts";

const measureSchema = z.object({
  name: z.string(),
  value: z.number(),
  unit: z.string(),
  /** Missing for what is only shown. */
  limit: z.number().optional(),
  met: z.boolean().optional(),
  page: z.string().optional(),
  device: z.string().optional(),
  profile: z.string().optional(),
  season: z.string().optional(),
  seed: z.int().optional(),
});

const resultSchema = z.object({
  layer: z.enum(HEAVY_LAYERS),
  size: z.enum(["small", "full"]),
  commit: z.string().regex(/^[\da-f]{40}$/),
  dirty: z.boolean(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().optional(),
  verdict: z.enum(["running", "passed", "failed", "invalid"]),
  seeds: z.array(z.int()),
  environment: z.object({
    processor: z.string(),
    processors: z.int().positive(),
    memoryBytes: z.int().positive(),
    node: z.string(),
    /** What each service may use. Only the load test has services. */
    limits: z.record(z.string(), z.string()).optional(),
  }),
  measures: z.array(measureSchema),
});

type Result = z.infer<typeof resultSchema>;
type Limits = NonNullable<Result["environment"]["limits"]>;

interface RunDescription extends Pick<Result, "layer" | "size" | "seeds"> {
  readonly limits?: Limits;
}

interface Context {
  readonly directory: string;
  readonly run: Run;
  readonly now: () => Date;
}

/** Writes at once that a run began, so that one that is killed is noticed. The returned function writes how it ended. */
export async function startResult(
  { limits, ...description }: RunDescription,
  { directory, run, now }: Context,
) {
  const [commit, changes] = await Promise.all([
    run("git", ["rev-parse", "HEAD"]),
    run("git", ["status", "--porcelain"]),
  ]);
  const started: Result = {
    ...description,
    commit,
    dirty: changes !== "",
    startedAt: now().toISOString(),
    verdict: "running",
    environment: {
      processor: cpus()[0]?.model ?? "unknown",
      processors: availableParallelism(),
      memoryBytes: totalmem(),
      node: process.version,
      ...(limits !== undefined && { limits }),
    },
    measures: [],
  };
  await writeResult(directory, started);
  return (verdict: "passed" | "failed" | "invalid", measures: Result["measures"]): Promise<void> =>
    writeResult(directory, { ...started, verdict, measures, endedAt: now().toISOString() });
}

async function writeResult(directory: string, result: Result): Promise<void> {
  const { layer, size } = result;
  // A small run must not take the place of a complete one.
  const path = join(directory, `${layer}${size === "full" ? "" : "-small"}.json`);
  await mkdir(directory, { recursive: true });
  // Nobody sees a file that is half written.
  await writeFile(`${path}.new`, `${JSON.stringify(resultSchema.parse(result), undefined, 2)}\n`);
  await rename(`${path}.new`, path);
}

/** Reads the latest complete run of a layer. Returns nothing if there is none, and `unreadable` for another content. */
export async function readResult(
  directory: string,
  layer: HeavyLayer,
): Promise<Result | "unreadable" | undefined> {
  const content = await readFile(join(directory, `${layer}.json`), "utf8").catch(
    (error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
      throw error;
    },
  );
  if (content === undefined) return undefined;
  try {
    const result = resultSchema.parse(JSON.parse(content));
    return result.layer === layer && result.size === "full" ? result : "unreadable";
  } catch {
    return "unreadable";
  }
}
