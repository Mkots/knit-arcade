/** Nobody knows whether the work will still succeed. */
export class OverdueError extends Error {
  override readonly name = "OverdueError";
}

/** The result of a work, or an `OverdueError` if it takes too long. The work itself goes on. */
export async function withinTime<Result>(work: Promise<Result>, limitMs: number): Promise<Result> {
  const { promise: timeout, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new OverdueError("The work took too long")), limitMs);
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
