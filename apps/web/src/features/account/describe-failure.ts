import { fieldErrorsSchema } from "@knit-arcade/contracts";

import { PlatformError } from "../gateway/ask-platform.ts";
import { texts } from "./texts.en.ts";

/** What went wrong with a form: at its fields, or as a whole. */
interface FormFailure {
  readonly email?: string | undefined;
  readonly password?: string | undefined;
  readonly form?: string | undefined;
}

const { errors } = texts;

/** Turns the answer to a form into sentences for the visitor. */
export function describeFailure(error: unknown): FormFailure {
  if (!(error instanceof PlatformError)) return { form: errors.unexpected };
  switch (error.code) {
    case "invalid_request":
      return describeFields(error.details);
    case "email_taken":
      return { email: errors.email.taken };
    case "rate_limited":
      return { form: errors.rate_limited(Math.ceil((error.retryAfterSeconds ?? 60) / 60)) };
    case "invalid_credentials":
    case "account_blocked":
    case "part_closed":
    case "idempotency_conflict":
    case "unavailable":
      return { form: errors[error.code] };
    default:
      return { form: errors.unexpected };
  }
}

function describeFields(details: PlatformError["details"]): FormFailure {
  const parsed = fieldErrorsSchema.safeParse(details);
  const rules = new Map(parsed.data?.fields.map(({ field, rule }) => [field, rule]));
  const email = findText(errors.email, rules.get("email"));
  const password = findText(errors.password, rules.get("password"));
  return email === undefined && password === undefined
    ? { form: errors.unexpected }
    : { email, password };
}

function findText(sentences: Readonly<Record<string, string>>, rule: string | undefined) {
  return rule === undefined ? undefined : (sentences[rule] ?? errors.unexpected);
}
