import { fieldErrorsSchema } from "@knit-arcade/contracts";

import { emailFailureTexts, formFailureTexts, passwordFailureTexts } from "../../texts/account.ts";
import { PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";

/** What went wrong with a form: at its fields, or as a whole. */
interface FormFailure {
  readonly email?: string | undefined;
  readonly password?: string | undefined;
  readonly form?: string | undefined;
}

/** Turns the answer to a form into sentences for the visitor. */
export function describeFailure(error: unknown, language: Language): FormFailure {
  const texts = textsIn(formFailureTexts, language);
  if (!(error instanceof PlatformError)) return { form: texts.unexpected };
  switch (error.code) {
    case "invalid_request":
      return describeFields(error.details, language);
    case "email_taken":
      return { email: textsIn(emailFailureTexts, language).taken };
    case "rate_limited":
      return { form: texts.rate_limited(Math.ceil((error.retryAfterSeconds ?? 60) / 60)) };
    case "invalid_credentials":
    case "account_blocked":
    case "part_closed":
    case "idempotency_conflict":
    case "unavailable":
      return { form: texts[error.code] };
    default:
      return { form: texts.unexpected };
  }
}

function describeFields(details: PlatformError["details"], language: Language): FormFailure {
  const { unexpected } = textsIn(formFailureTexts, language);
  const parsed = fieldErrorsSchema.safeParse(details);
  const rules = new Map(parsed.data?.fields.map(({ field, rule }) => [field, rule]));
  const find = (sentences: Readonly<Record<string, string>>, rule: string | undefined) =>
    rule === undefined ? undefined : (sentences[rule] ?? unexpected);
  const email = find(textsIn(emailFailureTexts, language), rules.get("email"));
  const password = find(textsIn(passwordFailureTexts, language), rules.get("password"));
  return email === undefined && password === undefined ? { form: unexpected } : { email, password };
}
