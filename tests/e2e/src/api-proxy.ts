import { z } from "zod";

import { API } from "./addresses.ts";

export const CONTROL_PATH = "/__disturb";

export const disturbanceSchema = z.object({
  path: z.string().startsWith("/"),
  effect: z.enum(["fail", "wait"]),
});

/** Lets a path of the API break its connection or never answer, for the browser and for the web application. */
export async function disturb(path: string, effect: "fail" | "wait"): Promise<void> {
  await fetch(new URL(CONTROL_PATH, API), {
    method: "PUT",
    body: JSON.stringify({ path, effect }),
  });
}

/** Lets every path work again. */
export async function calm(): Promise<void> {
  await fetch(new URL(CONTROL_PATH, API), { method: "DELETE" });
}
