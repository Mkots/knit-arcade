import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { availableParallelism, cpus, totalmem } from "node:os";
import { join } from "node:path";

import type { Run } from "@knit-arcade/operations/run";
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
  /** Which part of a run that several computers share. All of them together are one complete run. */
  part: z
    .object({ number: z.int().positive(), of: z.int().positive() })
    .refine(({ number, of }) => number <= of)
    .optional(),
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
  readonly part?: Result["part"];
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
  const { layer, size, part } = result;
  // A small run must not take the place of a complete one, and neither must a part.
  const name = `${layer}${size === "full" ? "" : "-small"}${part === undefined ? "" : `-${part.number}-of-${part.of}`}`;
  const path = join(directory, `${name}.json`);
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
  const names = await readdir(directory).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  });
  const pattern = new RegExp(String.raw`^${layer}(-\d+-of-\d+)?\.json$`);
  const results = await Promise.all(
    names
      .filter((name) => pattern.test(name))
      .map(async (name) => parseResult(await readFile(join(directory, name), "utf8"), layer)),
  );
  const readable = results.filter((result) => result !== "unreadable");
  if (readable.length < results.length) return "unreadable";
  const whole = readable.filter(({ part }) => part === undefined);
  const joined = joinParts(readable.filter(({ part }) => part !== undefined));
  return [...whole, ...(joined === undefined ? [] : [joined])]
    .toSorted((one, other) => one.startedAt.localeCompare(other.startedAt))
    .at(-1);
}

function parseResult(content: string, layer: HeavyLayer): Result | "unreadable" {
  try {
    const result = resultSchema.parse(JSON.parse(content));
    return result.layer === layer && result.size === "full" ? result : "unreadable";
  } catch {
    return "unreadable";
  }
}

/** One result for all parts of a run. Without each of them, or with parts of different commits, there is no complete run. */
function joinParts(parts: readonly Result[]): Result | undefined {
  const [first] = parts;
  if (first?.part === undefined) return undefined;
  const { commit, part } = first;
  const numbers = new Set(parts.map((each) => each.part?.number));
  const belongTogether = parts.every((each) => each.commit === commit && each.part?.of === part.of);
  if (!belongTogether || numbers.size !== part.of) return undefined;
  const verdicts = new Set(parts.map(({ verdict }) => verdict));
  const worst = (["running", "failed", "invalid"] as const).find((each) => verdicts.has(each));
  const starts = parts.map(({ startedAt }) => startedAt).toSorted();
  const ends = parts.flatMap(({ endedAt }) => endedAt ?? []).toSorted();
  const { endedAt: _, ...rest } = first;
  return {
    ...rest,
    dirty: parts.some(({ dirty }) => dirty),
    startedAt: starts[0] ?? first.startedAt,
    ...(ends.length === parts.length && { endedAt: ends.at(-1) }),
    verdict: worst ?? "passed",
    seeds: parts.flatMap(({ seeds }) => seeds),
    measures: parts.flatMap(({ measures }) => measures),
  };
}
