import config from "@payload-config";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { createDelivery } from "./config.ts";
import { openPayload } from "./open-payload.ts";
import { deliverDue } from "./publications/deliver.ts";
import { readSettings } from "./settings.ts";

const PAUSE_MS = 5000;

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

const payload = await openPayload(await config);
const delivery = createDelivery(readSettings(process.env), () => new Date());

/** What waits, and what an earlier process left behind, is sent without a person. */
async function deliverRegularly(): Promise<void> {
  try {
    await deliverDue(payload, delivery);
  } catch (error) {
    // The next round tries again, for example after the database is back.
    payload.logger.error({ err: error }, "publications could not be read");
  }
  setTimeout(() => void deliverRegularly(), PAUSE_MS);
}
void deliverRegularly();

export default createServerEntry({
  async fetch(request) {
    const response = await handler.fetch(request);
    response.headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
    response.headers.set("referrer-policy", "same-origin");
    response.headers.set("x-content-type-options", "nosniff");
    return response;
  },
});
