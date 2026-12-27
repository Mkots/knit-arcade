import { getPayload, type Payload, type SanitizedConfig } from "payload";

/** Connects Payload to its database. The process survives the loss of a connection that nobody uses at the moment. */
export async function openPayload(config: SanitizedConfig, key?: string): Promise<Payload> {
  const payload = await getPayload({ config, ...(key === undefined ? {} : { key }) });
  payload.db.pool.on("error", (error) => {
    payload.logger.warn({ err: error }, "connection to the database lost");
  });
  return payload;
}
