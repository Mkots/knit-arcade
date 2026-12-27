import { expect, it } from "vitest";
import { z } from "zod";

import { parseDocument } from "./reasons.ts";

const schema = z.strictObject({
  title: z.string().min(1).max(5),
  theme: z.enum(["winter", "spring"]),
  days: z.array(z.strictObject({ day: z.int().min(1).max(31) })).max(2),
  target: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("page"), slug: z.string() }),
    z.strictObject({ type: z.literal("shop") }),
  ]),
  start: z
    .string()
    .refine((value) => value !== "taken", { params: { code: "not_unique" }, error: "Is taken" }),
});
const valid = {
  title: "Frost",
  theme: "winter",
  days: [{ day: 1 }],
  target: { type: "shop" },
  start: "now",
};
const codesOf = (change: object) => {
  const parsed = parseDocument(schema, { ...valid, ...change });
  return parsed.status === "valid" ? [] : parsed.reasons.map(({ field, code }) => [field, code]);
};

it("returns a right document as the schema reads it", () => {
  expect(parseDocument(schema, valid)).toEqual({ status: "valid", document: valid });
});

it.each([
  [{ title: undefined }, "title", "required"],
  [{ title: null }, "title", "required"],
  [{ title: 5 }, "title", "invalid"],
  [{ title: "" }, "title", "too_short"],
  [{ title: "Frosty" }, "title", "too_long"],
  [{ theme: "desert" }, "theme", "not_in_list"],
  [{ theme: undefined }, "theme", "required"],
  [{ theme: null }, "theme", "required"],
  [{ days: [{ day: 1 }, { day: 32 }] }, "days.1.day", "out_of_range"],
  [{ days: [{ day: 1, amount: 9 }] }, "days.0.amount", "unknown_field"],
  [{ days: [{ day: 1 }, { day: 2 }, { day: 3 }] }, "days", "too_long"],
  [{ target: { type: "wallet" } }, "target.type", "not_in_list"],
  [{ target: { type: "page" } }, "target.slug", "required"],
  [{ start: "taken" }, "start", "not_unique"],
])("names the field and the code of %o", (change, field, code) => {
  expect(codesOf(change)).toEqual([[field, code]]);
});

it("names everything that is wrong at once", () => {
  expect(codesOf({ theme: "desert", multiplier: 2, price: 5 })).toEqual([
    ["theme", "not_in_list"],
    ["multiplier", "unknown_field"],
    ["price", "unknown_field"],
  ]);
});
