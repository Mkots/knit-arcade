import { z } from "zod";

/** The page to which a visitor wants to return. It is checked when it is used. */
export const returnSearchSchema = z.object({ to: z.string().optional().catch(undefined) });

/** What all pages of accounts have in common: search engines and caches leave them alone. */
export const accountRoute = {
  headers: () => ({ "cache-control": "private, no-store" }),
  describe: (title: string) => ({
    meta: [{ title: `${title} · Knit Arcade` }, { name: "robots", content: "noindex" }],
  }),
};
