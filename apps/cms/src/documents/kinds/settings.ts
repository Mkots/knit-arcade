import { SETTINGS_ID, settingsDocumentSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import type { DocumentKind } from "../kind.ts";
import { keepPicture, pictureFields, readPicture } from "../picture-field.ts";

const rowSchema = z.object({
  contactEmail: z.string().trim().nullish(),
  notice: z.object({ en: z.string().trim().nullish() }).nullish(),
});

export const settings: DocumentKind = {
  kind: "settings",
  slug: "settings",
  labels: { singular: "Global settings", plural: "Global settings" },
  onlyId: SETTINGS_ID,
  fields: [
    {
      name: "contactEmail",
      type: "text",
      label: "Contact address",
      admin: { description: "An email address of at most 254 characters, or empty" },
    },
    {
      name: "notice",
      type: "textarea",
      localized: true,
      label: "Notice on every page",
      admin: { description: "At most 200 characters, or empty" },
    },
    ...pictureFields("sharePicture", "Picture for shared links"),
  ],
  toDocument(row) {
    const { contactEmail, notice } = rowSchema.parse(row);
    const { picture, reasons } = readPicture(row, "sharePicture");
    const text = notice?.en ?? "";
    return {
      document: {
        contactEmail: contactEmail === undefined || contactEmail === "" ? null : contactEmail,
        sharePicture: picture,
        notice: text === "" ? null : { en: text },
      },
      reasons,
    };
  },
  fromDocument(document) {
    const { contactEmail, notice, sharePicture } = settingsDocumentSchema.parse(document);
    return {
      contactEmail,
      notice: notice?.en ?? null,
      ...keepPicture("sharePicture", sharePicture),
    };
  },
};
