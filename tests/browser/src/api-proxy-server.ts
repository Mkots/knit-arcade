import { randomInt } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, request, type ServerResponse } from "node:http";

import { API, API_BEHIND_PROXY } from "./addresses.ts";
import { CONTROL_PATH, disturbanceSchema } from "./api-proxy.ts";

// Passes everything on to the API, except for the paths that a test disturbs. Runs until Playwright stops it.
const disturbed = new Map<string, "fail" | "wait">();

async function readBody(incoming: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
  await once(incoming, "end");
  return Buffer.concat(chunks).toString();
}

async function control(incoming: IncomingMessage, response: ServerResponse): Promise<void> {
  if (incoming.method === "DELETE") disturbed.clear();
  else {
    const { path, effect } = disturbanceSchema.parse(JSON.parse(await readBody(incoming)));
    disturbed.set(path, effect);
  }
  response.writeHead(204).end();
}

/**
 * Each message about a visit gets an address of its own, or the pages of all tests together would reach the limit of one address. A
 * test cannot do that with a header, because a page that closes sends its message without the headers of the test.
 */
function chooseAddress(pathname: string): Record<string, string> {
  if (pathname !== "/v1/web-vitals") return {};
  return { "x-client-address": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` };
}

function forward(incoming: IncomingMessage, response: ServerResponse, pathname: string): void {
  const { method, url = "/" } = incoming;
  const headers = { ...incoming.headers, ...chooseAddress(pathname) };
  const onward = request(new URL(url, API_BEHIND_PROXY), { method, headers }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
  });
  onward.on("error", () => response.destroy());
  incoming.pipe(onward);
}

const server = createServer((incoming, response) => {
  const { pathname } = new URL(incoming.url ?? "/", API);
  if (pathname === CONTROL_PATH) {
    void control(incoming, response);
    return;
  }
  const effect = disturbed.get(pathname);
  // Without an answer, as if nobody listened, or as if somebody never came to an end.
  if (effect === "fail") incoming.destroy();
  else if (effect === undefined) forward(incoming, response, pathname);
});
server.listen(Number(new URL(API).port));

process.once("SIGTERM", () => {
  server.closeAllConnections();
  server.close();
});
