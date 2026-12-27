import { z } from "zod";

const errorSchema = z.object({ errors: z.array(z.object({ message: z.string() })).min(1) });

export type Answer =
  | { readonly status: "done"; readonly body: unknown }
  | {
      readonly status: "failed";
      readonly problem: string;
      /** Nobody can say whether it was done. */
      readonly isUnknown: boolean;
    };

/** Sends something that changes the CMS or the platform, and says what went wrong in words for an administrator. */
export async function post(address: string, content: object = {}, key?: string): Promise<Answer> {
  const headers = {
    "content-type": "application/json",
    ...(key === undefined ? {} : { "idempotency-key": key }),
  };
  return send(
    address,
    { method: "POST", headers, body: JSON.stringify(content) },
    "The result is not known. Look at the current state first.",
  );
}

/** Asks for something that is only shown. */
export async function read(address: string): Promise<Answer> {
  return send(address, {}, "The CMS does not answer.");
}

async function send(address: string, request: RequestInit, unanswered: string): Promise<Answer> {
  try {
    const response = await fetch(address, request);
    const body: unknown = await response.json();
    if (response.ok) return { status: "done", body };
    const [error] = errorSchema.safeParse(body).data?.errors ?? [];
    return {
      status: "failed",
      problem: error?.message ?? "This was not possible.",
      isUnknown: response.status >= 500,
    };
  } catch {
    return { status: "failed", problem: unanswered, isUnknown: true };
  }
}
