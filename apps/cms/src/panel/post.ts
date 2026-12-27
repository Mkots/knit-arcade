import { z } from "zod";

const errorSchema = z.object({ errors: z.array(z.object({ message: z.string() })).min(1) });

export type Answer =
  | { readonly status: "done"; readonly body: unknown }
  | { readonly status: "failed"; readonly problem: string };

/** Sends something that changes the CMS, and says what went wrong in words for an administrator. */
export async function post(address: string, content: object = {}): Promise<Answer> {
  try {
    const response = await fetch(address, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(content),
    });
    const body: unknown = await response.json();
    if (response.ok) return { status: "done", body };
    const [error] = errorSchema.safeParse(body).data?.errors ?? [];
    return { status: "failed", problem: error?.message ?? "This was not possible." };
  } catch {
    return {
      status: "failed",
      problem: "The result is not known. Look at the current state first.",
    };
  }
}
