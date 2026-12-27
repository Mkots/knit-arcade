/** How long others may keep an answer, in seconds. Only `server.ts` reads this header, and no visitor gets it. */
export const SHARED_SECONDS_HEADER = "x-shared-seconds";

export const MAX_SHARED_SECONDS = 60;

interface AnswerFacts {
  /** Whether the request has the cookie of a sign-in session, whatever it contains. */
  readonly hasSession: boolean;
  readonly status: number;
  /** What the page said about itself, or null if it said nothing. */
  readonly sharedSeconds: string | null;
}

/** Decides who may keep an answer. Whatever does not say that it is for everybody belongs to one visitor. */
// [impl:lobby-content/fr-011#1]
export function decideCaching({ hasSession, status, sharedSeconds }: AnswerFacts): {
  readonly "cache-control": string;
  readonly vary?: string;
} {
  const seconds = Math.min(Math.trunc(Number(sharedSeconds ?? 0)), MAX_SHARED_SECONDS);
  if (hasSession || status !== 200 || !(seconds > 0)) {
    return { "cache-control": "private, no-store" };
  }
  // Somebody who signs in gets another page.
  return { "cache-control": `public, max-age=${seconds}`, vary: "Cookie" };
}

/** A page of the web application, and neither a request of its scripts nor one for the backend. */
const isPage = ({ method, url }: Request): boolean =>
  (method === "GET" || method === "HEAD") && !/^\/(?:api|_serverFn)\//.test(new URL(url).pathname);

/**
 * A page for guests only gets to know its address, so nothing that the visitor prefers can reach what others may keep. The browser
 * applies the preferences.
 */
export function hideVisitor(request: Request, hasSession: boolean): Request {
  if (hasSession || !isPage(request)) return request;
  const { method, url, signal } = request;
  return new Request(url, { method, signal, headers: { accept: "text/html" } });
}
