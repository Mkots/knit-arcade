import { z } from "zod";

function isSafeEntryUrl(value: string): boolean {
  const url = URL.parse(value);
  if (url === null || url.username !== "" || url.password !== "") return false;
  return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
}

export const gameManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1).max(80),
  entryUrl: z
    .string()
    .refine(isSafeEntryUrl, "Must be an https address without credentials, or http on localhost"),
  protocolVersions: z.array(z.int().positive()).min(1),
  capabilities: z.array(z.string()),
});

export type GameManifest = z.infer<typeof gameManifestSchema>;
