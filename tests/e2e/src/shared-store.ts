/** An answer as a store between the visitors and the platform hands it out. */
interface StoredAnswer {
  readonly body: string;
  readonly headers: Headers;
  readonly isFromStore: boolean;
}

interface Kept extends StoredAnswer {
  readonly until: number;
  /** What the request had in the headers that the answer depends on. */
  readonly variant: Readonly<Record<string, string>>;
}

/** Keeps answers exactly as their headers allow it, for everybody who asks through it. */
export function createSharedStore() {
  const kept = new Map<string, Kept[]>();

  return async (url: string, request: Readonly<Record<string, string>>): Promise<StoredAnswer> => {
    const fits = ({ until, variant }: Kept) =>
      until > Date.now() &&
      Object.entries(variant).every(([name, value]) => (request[name] ?? "") === value);
    const found = kept.get(url)?.find(fits);
    if (found !== undefined) return { ...found, isFromStore: true };

    const response = await fetch(url, { headers: request });
    const { headers } = response;
    const answer = { body: await response.text(), headers, isFromStore: false };
    const seconds = /^public, max-age=(\d+)$/.exec(headers.get("cache-control") ?? "")?.[1];
    if (seconds !== undefined) {
      const names = (headers.get("vary") ?? "").split(",").map((name) => name.trim().toLowerCase());
      const variant = Object.fromEntries(
        names.filter(Boolean).map((name) => [name, request[name] ?? ""]),
      );
      const until = Date.now() + Number(seconds) * 1000;
      kept.set(url, [...(kept.get(url) ?? []), { ...answer, until, variant }]);
    }
    return answer;
  };
}
