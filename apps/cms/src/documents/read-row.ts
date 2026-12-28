import { LOCALES } from "@knit-arcade/contracts";
import type { PayloadRequest } from "payload";

import type { DocumentKind } from "./kind.ts";

/** The stored values of a document in every language. With depth 1 they have the pictures, and with 0 only their identifiers. */
export async function readRow(
  req: PayloadRequest,
  { slug }: Pick<DocumentKind, "slug">,
  id: string,
  options: { readonly depth: 0 | 1; readonly overrideAccess: boolean },
): Promise<unknown> {
  const { locale } = req;
  try {
    return await req.payload.findByID({
      ...options,
      collection: slug,
      id,
      locale: "all",
      req,
    });
  } finally {
    // Payload changes the language of the request, which the next save would use.
    req.locale = locale ?? LOCALES[0];
  }
}
