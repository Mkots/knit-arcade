import config from "@payload-config";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { removeOldEntries } from "./audit/retention.ts";
import { createDelivery } from "./config.ts";
import { reportFailure, startErrorReports } from "./error-reports.ts";
import { openPayload } from "./open-payload.ts";
import { deliverDue } from "./publications/deliver.ts";
import { readSettings } from "./settings.ts";

const PAUSE_MS = 5000;
const HOUR_MS = 60 * 60 * 1000;

// The panel of Payload starts with a script and styles inside of the page, without a nonce.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const settings = readSettings(process.env);
startErrorReports(settings.reports);
const payload = await openPayload(await config);
const delivery = createDelivery(settings, () => new Date());

/** Does something again and again. The next round tries again after a failure, for example when the database is back. */
async function repeat(work: () => Promise<unknown>, pause: number, failed: string): Promise<void> {
  try {
    await work();
  } catch (error) {
    payload.logger.error({ err: error }, failed);
    reportFailure(error);
  }
  // A pause does not keep a process alive whose server has stopped.
  setTimeout(() => void repeat(work, pause, failed), pause).unref();
}

// What waits, and what an earlier process left behind, is sent without a person.
void repeat(async () => deliverDue(payload, delivery), PAUSE_MS, "publications could not be read");
void repeat(
  async () => removeOldEntries(payload, new Date()),
  HOUR_MS,
  "old entries of the audit could not be removed",
);

/** For the check of the container. The platform may be down, because publications wait for it. */
async function answerReady(): Promise<Response> {
  try {
    await payload.db.pool.query("select 1");
    return Response.json({ status: "ready" });
  } catch {
    return Response.json({ status: "not_ready" }, { status: 503 });
  }
}

export default createServerEntry({
  async fetch(request) {
    if (new URL(request.url).pathname === "/health/ready") return answerReady();
    const response = await handler.fetch(request);
    response.headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
    response.headers.set("referrer-policy", "same-origin");
    response.headers.set("x-content-type-options", "nosniff");
    return response;
  },
});
