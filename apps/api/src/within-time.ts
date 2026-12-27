const TIMEOUT_MS = 200;

/** Does not wait longer for the ephemeral store than it is worth. The command itself may still have its effect. */
export async function withinTime<Result>(
  command: Promise<Result>,
  timeoutMs = TIMEOUT_MS,
): Promise<Result> {
  const { promise: timeout, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new Error("Valkey did not answer in time")), timeoutMs);
  try {
    return await Promise.race([command, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
