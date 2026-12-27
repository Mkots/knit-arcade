import type { FieldError, FieldErrors } from "@knit-arcade/contracts";

import { Refusal } from "../../refusal.ts";

/** Names every field that breaks a rule, so that a form can say it at the right place. */
export function refuseFields(fields: FieldError[]): Refusal {
  const details: FieldErrors = { fields };
  return new Refusal(400, "invalid_request", "A field breaks a rule", { details: { ...details } });
}
