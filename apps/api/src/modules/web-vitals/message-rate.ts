const MESSAGES = 60;
const MINUTE_MS = 60_000;
const MAX_ADDRESSES = 10_000;
/** Shared by all addresses above the limit. No network address looks like this. */
const OTHERS = "others";

export interface MessageRate {
  /** Counts a message, and tells whether it is one of the first 60 of its address in this minute. */
  accept(address: string): boolean;
}

/** Counts messages for each network address. The addresses are only in memory, and all of them are forgotten after a minute. */
export function createMessageRate(): MessageRate {
  const counts = new Map<string, number>();

  return {
    accept: (address) => {
      // By a timer and not with the next message, so that no address stays when nobody comes any more.
      if (counts.size === 0) setTimeout(() => counts.clear(), MINUTE_MS).unref();
      const key = counts.has(address) || counts.size < MAX_ADDRESSES ? address : OTHERS;
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return count <= MESSAGES;
    },
  };
}
