import { z } from "zod";

/** The place of a session in the order of the charges. */
export interface Position {
  readonly chargedAt: Date;
  readonly id: string;
}

const positionSchema = z.tuple([z.iso.datetime({ precision: 3 }), z.uuid()]);

export function writeCursor({ chargedAt, id }: Position): string {
  return Buffer.from(`${chargedAt.toISOString()}/${id}`).toString("base64url");
}

/** Returns nothing for a text that no page has given. */
export function readCursor(cursor: string): Position | undefined {
  const parts = Buffer.from(cursor, "base64url").toString("utf8").split("/");
  const position = positionSchema.safeParse(parts);
  if (!position.success) return undefined;
  const [chargedAt, id] = position.data;
  return { chargedAt: new Date(chargedAt), id };
}
