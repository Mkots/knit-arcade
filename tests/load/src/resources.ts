import { PROCESSOR_SHARE, PROCESSORS } from "./limits.ts";
import type { Judgement } from "./samples.ts";

/** What Docker said about a service at one instant. */
export interface Reading {
  readonly service: string;
  /** Since when all readings of an instant belong together. */
  readonly at: number;
  /** The number of processors that it used, such as 0.5. */
  readonly processors: number;
  readonly memory: number;
  readonly memoryLimit: number;
  /** Changes when the service starts again, whoever starts it. */
  readonly startedAt: string;
}

/** Judges the use of the processors by all services together, and memory and restarts of each one. */
// [impl:platform-quality/fr-008#1]
export function judgeResources(readings: readonly Reading[]): Judgement[] {
  const instants = new Set(readings.map(({ at }) => at)).size;
  if (instants === 0) throw new Error("Nobody watched the services");
  const used = readings.reduce((sum, { processors }) => sum + processors, 0);
  const share = used / instants / PROCESSORS;
  const services = Object.entries(Object.groupBy(readings, ({ service }) => service));
  return [
    {
      name: "mean use of the processors",
      unit: "share",
      value: share,
      limit: PROCESSOR_SHARE,
      met: share <= PROCESSOR_SHARE,
    },
    ...services.flatMap(([service, own = []]) => judgeService(service, own)),
  ];
}

function judgeService(service: string, readings: readonly Reading[]): Judgement[] {
  const memory = Math.max(...readings.map((reading) => reading.memory));
  const limit = Math.min(...readings.map((reading) => reading.memoryLimit));
  const restarts = new Set(readings.map(({ startedAt }) => startedAt)).size - 1;
  return [
    // The kernel ends a service at its limit, so whoever reaches it did not stay within it.
    { name: `memory of ${service}`, unit: "bytes", value: memory, limit, met: memory < limit },
    {
      name: `restarts of ${service}`,
      unit: "times",
      value: restarts,
      limit: 0,
      met: restarts === 0,
    },
  ];
}
