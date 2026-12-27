import { z } from "zod";

import { describePage } from "../app-shell/page-title.ts";
import type { Language } from "../language/languages.ts";

/** The page to which a visitor wants to return. It is checked when it is used. */
export const returnSearchSchema = z.object({ to: z.string().optional().catch(undefined) });

/** The sign-in also says what happened before it. */
export const signInSearchSchema = returnSearchSchema.extend({
  after: z.literal("reset").optional().catch(undefined),
});

/** What all pages of accounts have in common: search engines and caches leave them alone. */
export const accountRoute = {
  headers: () => ({ "cache-control": "private, no-store" }),
  describe: (language: Language, title: string) => ({
    meta: [...describePage(language, title).meta, { name: "robots", content: "noindex" }],
  }),
};
