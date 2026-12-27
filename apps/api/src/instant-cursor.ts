import { z } from "zod";

/** A place in a list that is ordered by an instant and then by the identifier. */
export interface Position {
  readonly instant: Date;
  readonly id: string;
}

const positionSchema = z.tuple([z.iso.datetime({ precision: 3 }), z.uuid()]);

export function writeCursor({ instant, id }: Position): string {
  return Buffer.from(`${instant.toISOString()}/${id}`).toString("base64url");
}

/** Returns nothing for a text that no page has given. */
export function readCursor(cursor: string): Position | undefined {
  const parts = Buffer.from(cursor, "base64url").toString("utf8").split("/");
  const position = positionSchema.safeParse(parts);
  if (!position.success) return undefined;
  const [instant, id] = position.data;
  return { instant: new Date(instant), id };
}
