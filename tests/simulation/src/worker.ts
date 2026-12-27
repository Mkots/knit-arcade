import { parentPort } from "node:worker_threads";

import { type Job, runJob } from "./variants.ts";

/** Runs one simulation after the other for the main thread. */
parentPort?.on("message", (job: Job) => {
  // A thread has no origin.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  parentPort?.postMessage(runJob(job));
});
