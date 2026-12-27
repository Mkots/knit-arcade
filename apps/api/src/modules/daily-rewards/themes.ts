import {
  type Calendar,
  type CalendarDocument,
  calendarDocumentSchema,
  type PublicPicture,
  type Reason,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import {
  type Applied,
  createPermanentKind,
  type Definition,
  type DefinitionKind,
  parseDocument,
} from "../administration/index.ts";
import { daysInMonth } from "./rules.ts";

const FALLBACK_LOCALE = "en";

/** The form is checked by the module itself, so that one answer names wrong fields and broken rules together. */
const anyDocumentSchema = z.record(z.string(), z.json());
type AnyDocument = z.infer<typeof anyDocumentSchema>;

/** The fields that rules look at. One that has a wrong form is missing here, and the form says why. */
const ruledSchema = z.object({
  month: calendarDocumentSchema.shape.month.optional().catch(undefined),
  days: z
    .array(z.object({ day: z.int().min(1).max(31).optional().catch(undefined) }).catch({}))
    .catch([]),
});
type RuledFields = z.infer<typeof ruledSchema>;

/** The kind `calendar`: how a month looks. It has no influence on rewards and prices. */
export function createCalendarKind({
  clock,
}: {
  readonly clock: () => Date;
}): DefinitionKind<AnyDocument> {
  return createPermanentKind({
    kind: "calendar",
    schema: anyDocumentSchema,
    apply: (tx, definition) => applyTheme(tx, definition, clock),
  });
}

/** Accepts a version as a whole, or says everything that is wrong with it. The order of versions is checked before. */
// [impl:daily-rewards/fr-017#1]
async function applyTheme(
  tx: Transaction,
  { id, version, document }: Definition<AnyDocument>,
  clock: () => Date,
): Promise<Applied> {
  // Two definitions could name the same month at the same time. Readers do not wait for this lock.
  await sql`lock table platform.calendar_theme in share row exclusive mode`.execute(tx);
  const parsed = parseDocument(calendarDocumentSchema, document);
  const ruled = ruledSchema.parse(document);
  const reasons = [
    ...(parsed.status === "refused" ? parsed.reasons : []),
    ...(await checkMonth(tx, id, ruled)),
    ...checkDays(ruled),
  ];
  if (parsed.status === "refused" || reasons.length > 0) return { status: "refused", reasons };
  const row = {
    month: parsed.document.month,
    version,
    document: JSON.stringify(parsed.document),
    accepted_at: clock(),
  };
  await tx
    .insertInto("platform.calendar_theme")
    .values({ id, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  return { status: "accepted" };
}

async function checkMonth(tx: Transaction, id: string, { month }: RuledFields): Promise<Reason[]> {
  if (month === undefined) return [];
  const other = await tx
    .selectFrom("platform.calendar_theme")
    .select("id")
    .where("month", "=", month)
    .where("id", "<>", id)
    .executeTakeFirst();
  if (other === undefined) return [];
  return [{ field: "month", code: "not_unique", message: "Another calendar has this month" }];
}

function checkDays({ month, days }: RuledFields): Reason[] {
  const last = month === undefined ? undefined : daysInMonth(month);
  const numbers = days.map(({ day }) => day);
  return numbers.flatMap((day, index) => {
    if (day === undefined) return [];
    const field = `days.${index}.day`;
    if (last !== undefined && day > last) {
      return [{ field, code: "out_of_range", message: `The month has ${last} days` }];
    }
    if (numbers.indexOf(day) === index) return [];
    return [{ field, code: "not_unique", message: "This day is in the list already" }];
  });
}

/** The definition of a month such as `2027-01`, if there is one. */
export async function readTheme(
  tx: Database,
  month: string,
): Promise<CalendarDocument | undefined> {
  const row = await tx
    .selectFrom("platform.calendar_theme")
    .select("document")
    .where("month", "=", month)
    .executeTakeFirst();
  return row && calendarDocumentSchema.parse(row.document);
}

interface PresentedTheme {
  readonly month: Calendar["theme"];
  readonly days: ReadonlyMap<
    number,
    { readonly text: string | null; readonly picture: PublicPicture | null }
  >;
}

/** A theme as a browser gets it, in one language. */
export function presentTheme(
  theme: CalendarDocument | undefined,
  { mediaUrl, locale }: { readonly mediaUrl: string; readonly locale: string },
): PresentedTheme {
  if (theme === undefined) return { month: null, days: new Map() };
  const show = ({ path, width, height }: CalendarDocument["picture"]): PublicPicture => ({
    url: new URL(path, `${mediaUrl}/`).href,
    width,
    height,
    alt: null,
  });
  return {
    month: {
      title: choose(theme.title, locale),
      description: choose(theme.description, locale),
      picture: show(theme.picture),
    },
    days: new Map(
      (theme.days ?? []).map(({ day, text, picture }) => [
        day,
        { text: text && choose(text, locale), picture: picture && show(picture) },
      ]),
    ),
  };
}

/** The language comes from a request, and may be anything. */
function choose(text: Readonly<Record<string, string>>, locale: string): string {
  return (Object.hasOwn(text, locale) ? text[locale] : text[FALLBACK_LOCALE]) ?? "";
}
