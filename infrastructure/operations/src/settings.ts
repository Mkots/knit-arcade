import { z } from "zod";

import { Refusal } from "./refusal.ts";

const required = z.string().trim().min(1);
const settingsSchema = z.object({ PIER_URL: required.pipe(z.url()), PIER_TOKEN: required });

/** Names every setting that is missing or not valid. Values never appear, because one of them is a secret. */
export function readSettings(environment: Readonly<Record<string, string | undefined>>) {
  const settings = settingsSchema.safeParse(environment);
  if (!settings.success) {
    const names = new Set(settings.error.issues.map(({ path }) => path.join(".")));
    throw new Refusal(`Missing or not valid: ${[...names].join(", ")}`);
  }
  return { url: settings.data.PIER_URL, token: settings.data.PIER_TOKEN };
}
