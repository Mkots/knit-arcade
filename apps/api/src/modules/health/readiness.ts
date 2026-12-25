import type { DependencyState, Readiness } from "@knit-arcade/contracts";

/** Resolves if the dependency answers, and rejects if it does not. */
export type Probe = () => Promise<unknown>;

const PROBE_TIMEOUT_MS = 2000;

/** Asks all dependencies at the same time. One that hangs counts as down. */
// [impl:engineering-foundation/fr-005#1]
export async function checkReadiness(
  probes: Readonly<Record<string, Probe>>,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<Readiness> {
  const dependencies = Object.fromEntries(
    await Promise.all(
      Object.entries(probes).map(
        async ([name, probe]) => [name, await probeState(probe, timeoutMs)] as const,
      ),
    ),
  );
  const isReady = Object.values(dependencies).every((state) => state === "up");
  return { status: isReady ? "ready" : "unavailable", dependencies };
}

async function probeState(probe: Probe, timeoutMs: number): Promise<DependencyState> {
  const { promise: timeout, resolve } = Promise.withResolvers<DependencyState>();
  const timer = setTimeout(() => resolve("down"), timeoutMs);
  const answer = probe().then(
    (): DependencyState => "up",
    (): DependencyState => "down",
  );
  try {
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
