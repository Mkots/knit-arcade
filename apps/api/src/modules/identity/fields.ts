import type { FieldError, FieldErrors } from "@knit-arcade/contracts";

import { Refusal } from "../../refusal.ts";

/** Refuses if there is a field that breaks a rule. */
export function checkFields(fields: readonly FieldError[]): void {
  if (fields.length > 0) throw refuseFields(fields);
}

/** Names every field that breaks a rule, so that a form can say it at the right place. */
export function refuseFields(fields: readonly FieldError[]): Refusal {
  const details: FieldErrors = { fields: [...fields] };
  return new Refusal(400, "invalid_request", "A field breaks a rule", { details: { ...details } });
}
