import { randomUUID } from "node:crypto";

import { handleEndpoints, type Payload } from "payload";

import { removeOldEntries } from "./audit/retention.ts";
import { type CmsOptions, createConfig, createDelivery, documentKinds } from "./config.ts";
import { openPayload } from "./open-payload.ts";
import { deliverDue } from "./publications/deliver.ts";
import type { CmsSettings } from "./settings.ts";

export { createFirstAdministrator } from "./administrators/first-administrator.ts";
export type { DocumentKind } from "./documents/kind.ts";
export { keepPicture, pictureFields, readPicture } from "./documents/picture-field.ts";
export { readSettings } from "./settings.ts";
export { documentKinds };

interface StartOptions extends Partial<Pick<CmsOptions, "kinds" | "push">> {
  readonly settings: CmsSettings;
  readonly clock?: () => Date;
}

/** The CMS without its panel, for a process that is no web server, such as a test. */
export async function startCms(options: StartOptions) {
  const { settings, clock = () => new Date(), kinds = documentKinds, push = false } = options;
  const delivery = createDelivery(settings, clock);
  const config = await createConfig({ settings, delivery, kinds, push });
  const key = randomUUID();
  const payload = await openPayload(config, key);

  return {
    payload,
    /** Answers a request below `/api`. */
    handle: async (request: Request): Promise<Response> =>
      handleEndpoints({ config, request, payloadInstanceCacheKey: key }),
    /** One round of what the server does every 5 seconds. */
    deliverDue: async () => deliverDue(payload, delivery),
    /** What the server does every hour. */
    removeOldEntries: async () => removeOldEntries(payload, clock()),
    stop: async () => {
      const { pool } = payload.db;
      await payload.destroy();
      await pool.end();
    },
  };
}

/** Brings the schema `cms` up to date. */
export async function migrateCms(settings: CmsSettings): Promise<void> {
  const cms = await startCms({ settings });
  await cms.payload.db.migrate();
  await cms.stop();
}

/** Creates an administrator who can sign in at once. Only for the operator and for tests, never for a request. */
export async function createActiveAdministrator(
  payload: Payload,
  person: {
    readonly name: string;
    readonly email: string;
    readonly password: string;
    readonly role: string;
  },
): Promise<string> {
  const { role, ...account } = person;
  const { docs } = await payload.find({
    overrideAccess: true,
    collection: "roles",
    where: { name: { equals: role } },
  });
  const [found] = docs;
  if (found === undefined) throw new Error("This role does not exist");
  const created = await payload.create({
    overrideAccess: true,
    collection: "administrators",
    data: { ...account, state: "active", roles: [found.id] },
    context: { createsAdministrator: true },
  });
  return String(created.id);
}
