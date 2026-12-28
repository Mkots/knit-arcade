import { SETTINGS_ID, settingsDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { localizedText, picture, text } from "../parts.ts";

export const settings = createDocumentKind({
  kind: "settings",
  slug: "settings",
  labels: { singular: "Global settings", plural: "Global settings" },
  onlyId: SETTINGS_ID,
  schema: settingsDocumentSchema,
  parts: {
    contactEmail: text({
      label: "Contact address",
      description: "An email address of at most 254 characters, or empty",
    }),
    notice: localizedText({
      label: "Notice on every page",
      description: "At most 200 characters, or empty",
      isLong: true,
    }),
    sharePicture: picture({ label: "Picture for shared links" }),
  },
});
