import { blockDetailsSchema, fieldErrorsSchema } from "@knit-arcade/contracts";

import {
  currentPasswordFailureTexts,
  emailFailureTexts,
  formFailureTexts,
  passwordFailureTexts,
} from "../../texts/account.ts";
import { PlatformError } from "../gateway/ask-platform.ts";
import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";

/** What went wrong with a form: at its fields, by their names, or as a whole. */
interface FormFailure {
  readonly fields: Readonly<Record<string, string>>;
  readonly form?: string | undefined;
}

/** Turns the answer to a form with these fields into sentences for the visitor. */
export function describeFailure(
  error: unknown,
  language: Language,
  names: readonly string[] = [],
): FormFailure {
  const texts = textsIn(formFailureTexts, language);
  if (!(error instanceof PlatformError)) return { fields: {}, form: texts.unexpected };
  const { code, details, retryAfterSeconds = 60 } = error;
  if (code === "invalid_request") return describeFields(details, language, names);
  if (code === "email_taken" && names.includes("email")) {
    return { fields: { email: textsIn(emailFailureTexts, language).taken } };
  }
  if (code === "invalid_credentials" && names.includes("currentPassword")) {
    const { wrong } = textsIn(currentPasswordFailureTexts, language);
    return { fields: { currentPassword: wrong } };
  }
  return { fields: {}, form: describeWhole(code, details, retryAfterSeconds, language) };
}

function describeWhole(
  code: string,
  details: PlatformError["details"],
  retryAfterSeconds: number,
  language: Language,
): string {
  const texts = textsIn(formFailureTexts, language);
  switch (code) {
    case "rate_limited":
      return texts.rate_limited(Math.ceil(retryAfterSeconds / 60));
    case "account_blocked": {
      const end = blockDetailsSchema.safeParse(details).data?.blockedUntil ?? null;
      if (end === null) return texts.account_blocked;
      return texts.account_blocked_until(formatsFor(language).instant(new Date(end)));
    }
    case "invalid_credentials":
    case "part_closed":
    case "idempotency_conflict":
    case "open_game_session":
    case "unavailable":
      return texts[code];
    default:
      return texts.unexpected;
  }
}

function describeFields(
  details: PlatformError["details"],
  language: Language,
  names: readonly string[],
): FormFailure {
  const { unexpected } = textsIn(formFailureTexts, language);
  const sentences: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    email: textsIn(emailFailureTexts, language),
    password: textsIn(passwordFailureTexts, language),
    newPassword: textsIn(passwordFailureTexts, language),
    currentPassword: textsIn(currentPasswordFailureTexts, language),
  };
  const broken = fieldErrorsSchema.safeParse(details).data?.fields ?? [];
  const fields = Object.fromEntries(
    broken
      .filter(({ field }) => names.includes(field))
      .map(({ field, rule }) => [field, sentences[field]?.[rule] ?? unexpected]),
  );
  return Object.keys(fields).length === 0 ? { fields, form: unexpected } : { fields };
}
