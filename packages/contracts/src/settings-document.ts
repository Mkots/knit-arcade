import { z } from "zod";

import { localizedText, optionalField, pictureSchema } from "./publications.ts";

/** The only document of the kind `settings`. */
export const SETTINGS_ID = "00000000-0000-7000-8000-000000000001";

/** Programs that show links do not all read AVIF, and expect exactly this size. */
const sharePictureSchema = pictureSchema({ maxAlt: 125 }).extend({
  width: z.int().min(1200).max(1200),
  height: z.int().min(630).max(630),
  type: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export const settingsDocumentSchema = z.strictObject({
  contactEmail: optionalField(z.email().max(254)),
  sharePicture: optionalField(sharePictureSchema),
  notice: optionalField(localizedText({ max: 200 })),
});

export type SettingsDocument = z.infer<typeof settingsDocumentSchema>;
