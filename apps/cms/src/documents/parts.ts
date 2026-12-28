import type { JsonValue, Reason } from "@knit-arcade/contracts";
import type { Field } from "payload";
import { z } from "zod";

import { keepPicture, pictureDraftSchema, pictureFields, readPicture } from "./picture-field.ts";

export const rowSchema = z.record(z.string(), z.unknown());
type Row = z.infer<typeof rowSchema>;

interface Read {
  readonly value: JsonValue;
  /** Their fields start with the name of the part. */
  readonly reasons: readonly Reason[];
}

/** One field of a document: how it is edited, and how its value gets into the document and back. */
export interface DocumentPart {
  fields(name: string): Field[];
  /** Something empty is `null`, and the platform knows whether it may be missing. */
  read(row: Row, name: string): Read;
  /** The values of the fields for a value of a document. They replace whatever was there, and `null` empties them. */
  keep(value: JsonValue, name: string): Record<string, JsonValue>;
  /** What somebody can save as this value. It has the right type, and may be `null` or incomplete. */
  readonly draft: z.ZodType;
}

export type DocumentParts = Readonly<Record<string, DocumentPart>>;

interface Description {
  readonly label: string;
  /** The limits, for the person who fills in the form. */
  readonly description?: string;
}

const describe = ({ label, description }: Description) => ({
  label,
  ...(description === undefined ? {} : { admin: { description } }),
});

/** Payload keeps the name `id` for itself, also inside of a group. */
const fieldName = (name: string): string => (name === "id" ? "identifier" : name);

/** A part with one field, whose value is the one of the document. */
function createPart(
  createField: (name: string) => Field,
  draft: z.ZodType,
  read: (value: unknown) => JsonValue = (value) => z.json().parse(value ?? null),
): DocumentPart {
  return {
    fields: (name) => [createField(fieldName(name))],
    read: (row, name) => ({ value: read(row[fieldName(name)]), reasons: [] }),
    keep: (value, name) => ({ [fieldName(name)]: value }),
    draft: draft.nullable(),
  };
}

const textSchema = z
  .string()
  .nullish()
  .transform((value) => value?.trim() ?? "");
const readText = (value: unknown) => textSchema.parse(value) || null;

export const text = (description: Description): DocumentPart =>
  createPart((name) => ({ name, type: "text", ...describe(description) }), z.string(), readText);

/** A list of single values. Payload only empties it with a list. */
function createList(
  createField: (name: string) => Field,
  entry: z.ZodType<JsonValue>,
): DocumentPart {
  const values = z.array(entry);
  const read = (value: unknown) => values.parse(value ?? []);
  return {
    ...createPart(createField, values, read),
    keep: (value, name) => ({ [name]: read(value) }),
  };
}

/** A text in each language. `isLong` gives it several lines. */
export function localizedText({
  isLong = false,
  ...description
}: Description & { readonly isLong?: boolean }): DocumentPart {
  const field = { localized: true, ...describe(description) } as const;
  return {
    ...createPart(
      (name) => (isLong ? { name, type: "textarea", ...field } : { name, type: "text", ...field }),
      z.strictObject({ en: z.string().nullable() }),
      (value) => {
        const en = readText(z.object({ en: z.unknown() }).nullish().parse(value)?.en);
        return en === null ? null : { en };
      },
    ),
    // A form is saved in one language at a time, and there is only one so far.
    keep: (value, name) => ({
      [name]: z.object({ en: z.string() }).nullish().parse(value)?.en ?? null,
    }),
  };
}

export const integer = (description: Description): DocumentPart =>
  createPart((name) => ({ name, type: "number", ...describe(description) }), z.number());

const isPossibleYear = (year: number) => year >= 1000 && year <= 9999;

/** A point in time, which the form shows in the time zone of the person. */
export const moment = ({ label, description }: Description): DocumentPart =>
  createPart(
    (name) => ({
      name,
      type: "date",
      label,
      admin: {
        date: { pickerAppearance: "dayAndTime" },
        ...(description === undefined ? {} : { description }),
      },
    }),
    // The database and the form know no other years.
    z.iso
      .datetime({ offset: true, abort: true })
      .refine(
        (value) => isPossibleYear(new Date(value).getUTCFullYear()),
        "This year is not possible",
      ),
  );

export const integers = (description: Description): DocumentPart =>
  createList(
    (name) => ({ name, type: "number", hasMany: true, ...describe(description) }),
    z.number(),
  );

export const texts = (description: Description): DocumentPart =>
  createList(
    (name) => ({ name, type: "text", hasMany: true, ...describe(description) }),
    z.string(),
  );

/** Something that is on or off, and never empty. */
export const toggle = ({
  isOn,
  ...description
}: Description & { readonly isOn: boolean }): DocumentPart =>
  createPart(
    (name) => ({ name, type: "checkbox", defaultValue: isOn, ...describe(description) }),
    z.boolean(),
    (value) => value === true,
  );

type Options = Description & { readonly options: readonly string[] };

export const choice = ({ options, ...description }: Options): DocumentPart =>
  createPart(
    (name) => ({ name, type: "select", options: [...options], ...describe(description) }),
    z.enum(options),
  );

export const choices = ({ options, ...description }: Options): DocumentPart =>
  createList(
    (name) => ({
      name,
      type: "select",
      hasMany: true,
      options: [...options],
      ...describe(description),
    }),
    z.enum(options),
  );

export const picture = ({ label }: Description): DocumentPart => ({
  fields: (name) => pictureFields(name, label),
  read: (row, name) => {
    const { picture: value, reasons } = readPicture(row, name);
    return { value, reasons };
  },
  keep: (value, name) => keepPicture(name, value),
  draft: pictureDraftSchema,
});

/** A picture that says nothing a text does not say. It never has a text alternative, whatever the upload says. */
export const decoration = ({ label }: Description): DocumentPart => {
  const part = picture({ label });
  return {
    ...part,
    fields: (name) => pictureFields(name, `${label}, only as decoration`),
    read: (row, name) => {
      const { value, reasons } = part.read(row, name);
      // An upload that is only named has no text alternative here, and what is wrong with it stays.
      if (value === null || "id" in rowOf(value)) return { value, reasons };
      return { value: { ...rowOf(value), alt: null }, reasons: [] };
    },
  };
};

const rowOf = (value: JsonValue) => z.record(z.string(), z.json()).parse(value);

/** Fields that belong together, such as an identifier and its version. */
export const group = (description: Description, parts: DocumentParts): DocumentPart => ({
  fields: (name) => [{ name, type: "group", fields: fieldsOf(parts), ...describe(description) }],
  read: (row, name) => {
    const { document, reasons } = readParts(parts, rowSchema.parse(row[name] ?? {}));
    return { value: document, reasons: below(name, reasons) };
  },
  keep: (value, name) => ({ [name]: keepParts(parts, rowSchema.parse(value ?? {})) }),
  draft: draftOf(parts).nullable(),
});

/** The same, but without any value it is left out as a whole. */
export const optionalGroup = (description: Description, parts: DocumentParts): DocumentPart => {
  const whole = group(description, parts);
  return {
    ...whole,
    read: (row, name) => {
      const read = whole.read(row, name);
      const values = Object.values(rowSchema.parse(read.value));
      return values.every((value) => value === null) ? { value: null, reasons: [] } : read;
    },
  };
};

/** A list whose entries are all edited in the same way. */
export const list = (description: Description, entry: DocumentPart): DocumentPart => {
  // The document has only the value of each entry, without a name.
  const NAME = "entry";
  return {
    fields: (name) => [
      { name, type: "array", fields: entry.fields(NAME), ...describe(description) },
    ],
    read: (row, name) => {
      const entries = z
        .array(rowSchema)
        .parse(row[name] ?? [])
        .map((value) => entry.read(value, NAME));
      return {
        value: entries.map(({ value }) => value),
        reasons: entries.flatMap(({ reasons }, index) =>
          reasons.map(({ field, code, message }) => ({
            field: `${name}.${index}${field.slice(NAME.length)}`,
            code,
            message,
          })),
        ),
      };
    },
    keep: (value, name) => ({
      [name]: z
        .array(z.json())
        .parse(value ?? [])
        .map((one) => entry.keep(one, NAME)),
    }),
    draft: z.array(entry.draft).nullable(),
  };
};

export function fieldsOf(parts: DocumentParts): Field[] {
  return Object.entries(parts).flatMap(([name, part]) => part.fields(name));
}

/** Knows every name and type, and does not mind if something is missing. */
export const draftOf = (parts: DocumentParts) =>
  z.strictObject(
    Object.fromEntries(Object.entries(parts).map(([name, { draft }]) => [name, draft.optional()])),
  );

export function readParts(
  parts: DocumentParts,
  row: Row,
): { readonly document: Record<string, JsonValue>; readonly reasons: readonly Reason[] } {
  const document: Record<string, JsonValue> = {};
  const reasons: Reason[] = [];
  for (const [name, part] of Object.entries(parts)) {
    const read = part.read(row, name);
    document[name] = read.value;
    reasons.push(...read.reasons);
  }
  return { document, reasons };
}

export function keepParts(parts: DocumentParts, document: Row): Record<string, JsonValue> {
  const kept = Object.entries(parts).map(([name, part]) =>
    part.keep(z.json().parse(document[name] ?? null), name),
  );
  return Object.assign({}, ...kept);
}

function below(name: string, reasons: readonly Reason[]): Reason[] {
  return reasons.map(({ field, code, message }) => ({ field: `${name}.${field}`, code, message }));
}
