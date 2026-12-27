import { appendFile, mkdir } from "node:fs/promises";

const directory = new URL("../../../reports/", import.meta.url);

/** Where the tests note how long the parts of their setup took. The reporter reads and removes it. */
export const PHASES_FILE = new URL("phases.jsonl", directory);

/** Notes how long an action takes, also if it fails. The name must not contain a value of a run. */
export async function measure<T>(phase: string, action: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await action();
  } finally {
    const seconds = (performance.now() - start) / 1000;
    await mkdir(directory, { recursive: true });
    await appendFile(PHASES_FILE, `${JSON.stringify({ phase, seconds })}\n`);
  }
}
