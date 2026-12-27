import { randomUUID } from "node:crypto";

import type { ErrorEnvelope } from "@knit-arcade/contracts";

import type { WebConfig } from "../../config.server.ts";
import { readSessionToken, writeSessionCookie } from "./session-cookie.server.ts";

export type GatewaySettings = Pick<WebConfig, "apiInternalUrl" | "gatewayKey" | "webOrigin"> & {
  readonly timeoutMs?: number;
};

const PREFIX = "/api";
const PATH = /^\/api\/v1\/[\w\-~.%/]+$/;
const SAFE_METHODS = new Set(["GET", "HEAD"]);
const METHODS = new Set([...SAFE_METHODS, "POST", "PUT", "PATCH", "DELETE"]);
const MAX_BODY_BYTES = 128 * 1024;
const TIMEOUT_MS = 5000;
const EXPORT = { path: "/v1/account/export", timeoutMs: 30_000 } as const;

/** Everything else that a browser sends stays here, above all headers that only the gateway may set. */
const REQUEST_HEADERS = ["accept", "content-type", "idempotency-key"];
const RESPONSE_HEADERS = [
  "content-disposition",
  "content-type",
  "idempotent-replay",
  "retry-after",
  "x-request-id",
];

/**
 * Passes a request of a page on to the Platform API with the identity of the player, and turns a session that starts or ends into
 * a cookie. It has no rule about accounts, and does not repeat anything.
 */
// [impl:player-identity/fr-008#1]
export async function forward(
  request: Request,
  clientAddress: string,
  settings: GatewaySettings,
): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  if (!isPlatformPath(pathname))
    return refuse(404, "not_found", "There is nothing at this address");
  const { method } = request;
  if (!METHODS.has(method)) return refuse(405, "invalid_request", "The method is not allowed");
  if (!SAFE_METHODS.has(method) && request.headers.get("origin") !== settings.webOrigin) {
    return refuse(403, "forbidden", "The origin is not allowed");
  }
  const body = SAFE_METHODS.has(method) ? undefined : await readBody(request);
  if (body === "too_large") return refuse(413, "invalid_request", "The body is too large");

  const path = pathname.slice(PREFIX.length);
  const timeoutMs = settings.timeoutMs ?? (path === EXPORT.path ? EXPORT.timeoutMs : TIMEOUT_MS);
  try {
    const response = await fetch(new URL(`${path}${search}`, settings.apiInternalUrl), {
      method,
      headers: createHeaders(request, clientAddress, settings.gatewayKey),
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      ...(body !== undefined && { body }),
    });
    // The time limit covers the body as well, so nobody gets half of an answer.
    const content = await response.arrayBuffer();
    return new Response(content.byteLength === 0 ? null : content, {
      status: response.status,
      headers: createAnswerHeaders(response.headers),
    });
  } catch {
    return refuse(503, "unavailable", "The platform does not answer at the moment");
  }
}

/** The address of the visitor, as the proxy in front of this server saw it. Entries before the last one are claims. */
export function readClientAddress(request: Request): string {
  const last = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (last !== undefined && last !== "") return last;
  // The server for Node.js adds the address of the connection, which is that of the visitor in development.
  return "ip" in request && typeof request.ip === "string" ? request.ip : "unknown";
}

/** Only what is certainly below `/v1`, however the Platform API may read the address. */
function isPlatformPath(pathname: string): boolean {
  if (!PATH.test(pathname)) return false;
  return pathname
    .slice(1)
    .split("/")
    .every((segment) => {
      const decoded = decode(segment);
      return decoded !== undefined && !["", ".", ".."].includes(decoded) && !/[/\\]/.test(decoded);
    });
}

function decode(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

/** Stops reading as soon as the limit is passed, whatever length the sender announced. */
async function readBody(request: Request): Promise<Uint8Array<ArrayBuffer> | "too_large"> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return "too_large";
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of request.body ?? []) {
    length += chunk.byteLength;
    // Leaving the loop also ends the stream.
    if (length > MAX_BODY_BYTES) return "too_large";
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

function createHeaders(request: Request, clientAddress: string, gatewayKey: string): Headers {
  const headers = pickHeaders(request.headers, REQUEST_HEADERS);
  headers.set("x-gateway-key", gatewayKey);
  headers.set("x-client-address", clientAddress);
  const token = readSessionToken(request.headers.get("cookie"));
  if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
  return headers;
}

function createAnswerHeaders(answer: Headers): Headers {
  const headers = pickHeaders(answer, RESPONSE_HEADERS);
  headers.set("cache-control", "private, no-store");
  const token = answer.get("x-session-start");
  if (token !== null) headers.set("set-cookie", writeSessionCookie(token));
  else if (answer.get("x-session-end") === "1") {
    headers.set("set-cookie", writeSessionCookie(undefined));
  }
  return headers;
}

function pickHeaders(from: Headers, names: readonly string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = from.get(name);
    if (value !== null) picked.set(name, value);
  }
  return picked;
}

function refuse(status: number, code: string, message: string): Response {
  const requestId = randomUUID();
  const body: ErrorEnvelope = { error: { code, message, requestId } };
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store", "x-request-id": requestId },
  });
}
