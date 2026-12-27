const MAX_SESSIONS = 150;
const MAX_DEMOS = 30;
const MAX_DEMOS_PER_ADDRESS = 5;

/** A place for one session. Giving it back twice has no effect. */
export interface Place {
  readonly release: () => void;
}

export interface Capacity {
  /** Takes a place at once, or says which limit is reached. Only a demo counts for its network address. */
  readonly take: (mode: "demo" | "paid", address: string) => Place | "server_full" | "demo_limit";
}

// [impl:game-server/fr-009#1]
export function createCapacity(): Capacity {
  const places = new Set<{ readonly address: string | undefined }>();
  return {
    take: (mode, address) => {
      if (places.size >= MAX_SESSIONS) return "server_full";
      if (mode === "demo") {
        const demos = [...places].filter((place) => place.address !== undefined);
        const own = demos.filter((place) => place.address === address);
        if (demos.length >= MAX_DEMOS || own.length >= MAX_DEMOS_PER_ADDRESS) return "demo_limit";
      }
      const place = { address: mode === "demo" ? address : undefined };
      places.add(place);
      return { release: () => void places.delete(place) };
    },
  };
}
