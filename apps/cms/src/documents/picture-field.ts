import type { JsonValue, Reason } from "@knit-arcade/contracts";
import type { Field } from "payload";
import { z } from "zod";

import { storedPath } from "../pictures/collection.ts";

const fileShape = {
  prefix: z.string(),
  _objectKey: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  filesize: z.number(),
  width: z.number(),
  height: z.number(),
};
/** All of its columns are empty for a picture without a smaller version. */
const smallFileSchema = z.object(fileShape);

const pictureRowSchema = z.object({
  ...fileShape,
  decorative: z.boolean().nullish(),
  variants: z
    .object({ small: z.record(z.string(), z.unknown()).nullish() })
    .nullish()
    .transform((variants) => smallFileSchema.safeParse(variants?.small).data ?? null),
  // Inside of a localized text, Payload fills in only the language of this text.
  alt: z
    .preprocess(
      (value) => (typeof value === "string" ? { en: value } : value),
      z.object({ en: z.string().trim().nullish() }),
    )
    .nullish(),
});

const rowSchema = z.record(z.string(), z.unknown());

/** The field for the picture that a document had when it was taken over. */
const keptName = (name: string) => `${name}Kept`;

/** A choice of an uploaded picture, beside the one that a document was taken over with. */
export function pictureFields(name: string, label: string): Field[] {
  return [
    { name, type: "upload", relationTo: "pictures", label },
    {
      name: keptName(name),
      type: "json",
      label: `${label} from the platform`,
      admin: {
        description: "Used until another picture is chosen. Empty it to have no picture.",
        condition: (_data, siblings) => Boolean(siblings[keptName(name)]),
      },
      // It belongs to the document that it came with, and the platform refuses it in another one.
      hooks: { beforeDuplicate: [() => null] },
    },
  ];
}

/** The values of the fields for a picture of a document in force, which stays exactly as it is. */
export function keepPicture(name: string, picture: JsonValue): Record<string, JsonValue> {
  return { [keptName(name)]: picture };
}

const describeFile = (file: z.infer<typeof smallFileSchema>) => ({
  path: storedPath(file),
  width: file.width,
  height: file.height,
  type: file.mimeType,
  bytes: file.filesize,
});

/** The picture as a document carries it, filled from the stored file. */
export function readPicture(
  row: unknown,
  name: string,
): { readonly picture: JsonValue; readonly reasons: readonly Reason[] } {
  const fields = rowSchema.parse(row);
  const chosen = fields[name];
  if (chosen === null || chosen === undefined)
    return { picture: z.json().parse(fields[keptName(name)] ?? null), reasons: [] };

  const stored = pictureRowSchema.parse(chosen);
  const small = stored.variants;
  const text = stored.alt?.en ?? "";
  const alt = stored.decorative === true || text === "" ? null : { en: text };
  const isDescribed = alt !== null || stored.decorative === true;
  return {
    picture: {
      ...describeFile(stored),
      // A version that is not lighter helps nobody.
      ...(small !== null && small.filesize < stored.filesize && { small: describeFile(small) }),
      alt,
    },
    reasons: isDescribed
      ? []
      : [
          {
            field: `${name}.alt`,
            code: "required",
            message: "The picture needs a text alternative or the mark that it is decorative",
          },
        ],
  };
}
