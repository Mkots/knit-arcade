import { once } from "node:events";
import { Worker } from "node:worker_threads";

import type { Job, Outcome } from "./variants.ts";

/** Shares simulations among threads. The outcomes have the order of the jobs, whichever ends first. */
export async function runJobs(
  jobs: readonly Job[],
  threads: number,
  report: (done: number) => void,
): Promise<Outcome[]> {
  const outcomes = new Map<number, Outcome>();
  const waiting = jobs.entries();
  const work = async (): Promise<void> => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url));
    try {
      for (const [index, job] of waiting) {
        // A thread has no origin.
        // oxlint-disable-next-line unicorn/require-post-message-target-origin
        worker.postMessage(job);
        // Each thread does one job at a time.
        // oxlint-disable-next-line no-await-in-loop
        const [outcome]: Outcome[] = await once(worker, "message");
        if (outcome === undefined) throw new Error("A thread gave no answer");
        outcomes.set(index, outcome);
        report(outcomes.size);
      }
    } finally {
      await worker.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(threads, jobs.length) }, work));
  return jobs.map((_, index) => {
    const outcome = outcomes.get(index);
    if (outcome === undefined) throw new Error("The outcome of a simulation is missing");
    return outcome;
  });
}
