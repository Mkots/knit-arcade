import { z } from "zod";

import { readJson } from "./request.ts";

/** Hides where the next page goes on, so that the CMS only hands it back. */
export function writeCursor(position: object | number | string | null): string | null {
  return position === null ? null : Buffer.from(JSON.stringify(position)).toString("base64url");
}

/** A cursor in a query, which leads to a position of this form. */
export function cursorSchema<Position extends z.ZodType>(position: Position) {
  return z
    .string()
    .max(500)
    .transform((value) => readJson(Buffer.from(value, "base64url").toString()))
    .pipe(position)
    .optional();
}
