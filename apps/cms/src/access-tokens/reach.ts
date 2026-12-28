import type { PayloadRequest } from "payload";

/**
 * Every request that a token can be used for, below the address of the API. `:kind` is a collection of documents. Nothing
 * else accepts a token, so a new address stays out of reach until somebody adds it here.
 */
const REACHABLE = [
  "GET /access-tokens/current",
  "GET /document-kinds",
  "GET /document-kinds/:kind",
  "GET /:kind",
  "POST /:kind/draft",
  "POST /:kind/take-over",
  "GET /:kind/:id/draft",
  "POST /:kind/:id/draft",
  "POST /:kind/:id/publish",
  "POST /:kind/:id/withdraw",
  "POST /:kind/:id/schedule",
  "POST /:kind/:id/cancel",
  "POST /:kind/:id/preview",
  "GET /publications",
  "GET /publications/:id",
  "GET /pictures",
  "POST /pictures",
  "GET /pictures/:id",
  "PATCH /pictures/:id",
  "DELETE /pictures/:id",
] as const;

const ID = String.raw`[\dA-Fa-f]{8}(?:-[\dA-Fa-f]{4}){3}-[\dA-Fa-f]{12}`;

/**
 * Compares the path as it was sent. Payload is more generous, for example with upper case, so whatever is written in another
 * way than here is refused.
 */
// [impl:cms-cli/fr-004#1]
export function createReach(
  kinds: readonly string[],
): (req: PayloadRequest | undefined) => boolean {
  const patterns = REACHABLE.map((request) => {
    const path = request.replace(":kind", `(?:${kinds.join("|")})`).replace(":id", ID);
    return new RegExp(`^${path}$`);
  });
  return (req) => {
    // The panel asks who is signed in without a request.
    if (req?.method === undefined) return false;
    const base = `${req.payload.config.routes.api}/`;
    if (!req.pathname.startsWith(base)) return false;
    const request = `${req.method} /${req.pathname.slice(base.length)}`;
    return patterns.some((pattern) => pattern.test(request)) && !asksOthers(req);
  };
}

/**
 * Whether a filter or an order looks into a related collection, such as `administrator.roles.name`. A token sees nothing there,
 * and Payload answers a long path like this with a failure that nobody catches, which would end the process.
 */
function asksOthers(req: PayloadRequest): boolean {
  const { where, sort } = req.query;
  // Payload also takes a filter as the text of a JSON object.
  if (typeof where === "string") return true;
  const names = [JSON.stringify(sort ?? ""), ...namesIn(where)];
  return names.some((name) => name.includes(".") || name.includes("__"));
}

function namesIn(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return [...Object.keys(value), ...Object.values(value).flatMap(namesIn)];
}
