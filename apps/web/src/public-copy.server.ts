interface PublicCopyOptions<Value> {
  /** Asks the backend. `undefined` means that nothing is at this address. Rejects if the backend does not answer. */
  readonly read: (address: string) => Promise<Value | undefined>;
  /** Milliseconds. */
  readonly now: () => number;
  /** So long nobody asks again. */
  readonly freshSeconds?: number;
  /** So long an answer stands in for a backend that does not answer. */
  readonly usableSeconds?: number;
  /** Called with the age of each answer that stands in. */
  readonly onOutdated?: (ageSeconds: number) => void;
}

export type PublicAnswer<Value> =
  | { readonly status: "current"; readonly value: Value }
  /** The backend does not answer, and this is what it said before. */
  | { readonly status: "outdated"; readonly value: Value }
  | { readonly status: "missing" }
  | { readonly status: "unavailable" };

interface Kept<Value> {
  readonly value: Value;
  readonly readAt: number;
}

/** A failed backend is left alone for this time, so that not every page waits for it. */
const REST_SECONDS = 5;

/**
 * Keeps the answers that are the same for every visitor, by their address. It never holds anything about a player. An address
 * without content is not kept, so invented ones do not fill the memory.
 */
// [impl:game-catalog/fr-018#1]
// [impl:lobby-content/fr-012#1]
export function createPublicCopy<Value>({
  read,
  now,
  freshSeconds = 30,
  usableSeconds = 3600,
  onOutdated,
}: PublicCopyOptions<Value>): (address: string) => Promise<PublicAnswer<Value>> {
  const kept = new Map<string, Kept<Value>>();
  const reading = new Map<string, Promise<PublicAnswer<Value>>>();
  let restUntil = -Infinity;

  const standIn = (address: string): PublicAnswer<Value> => {
    const entry = kept.get(address);
    const ageSeconds = entry === undefined ? Infinity : (now() - entry.readAt) / 1000;
    if (entry === undefined || ageSeconds > usableSeconds) {
      kept.delete(address);
      return { status: "unavailable" };
    }
    onOutdated?.(Math.floor(ageSeconds));
    return { status: "outdated", value: entry.value };
  };

  const ask = async (address: string): Promise<PublicAnswer<Value>> => {
    // The answer is at least as new as the question.
    const readAt = now();
    let value: Value | undefined;
    try {
      value = await read(address);
    } catch (error) {
      console.error("The backend did not answer", error);
      restUntil = now() + REST_SECONDS * 1000;
      return standIn(address);
    }
    if (value === undefined) {
      kept.delete(address);
      return { status: "missing" };
    }
    kept.set(address, { value, readAt });
    return { status: "current", value };
  };

  return (address) => {
    const entry = kept.get(address);
    if (entry !== undefined && now() - entry.readAt < freshSeconds * 1000) {
      return Promise.resolve({ status: "current", value: entry.value });
    }
    // Visitors who come at the same time share one request.
    const shared = reading.get(address);
    if (shared !== undefined) return shared;
    if (now() < restUntil) return Promise.resolve(standIn(address));

    const answer = ask(address).finally(() => reading.delete(address));
    reading.set(address, answer);
    return answer;
  };
}
