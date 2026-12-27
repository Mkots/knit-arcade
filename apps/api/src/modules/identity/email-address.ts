import type { FieldError, FieldRule } from "@knit-arcade/contracts";

import { checkFields, refuseFields } from "./fields.ts";

const MAX_LENGTH = 254;
/** What providers offer in practice: ASCII, no quotes, and a domain with a name and an ending. */
const FORM =
  /^(?=[^@]{1,64}@)[\w!#$%&'*+/=?^`{|}~-]+(?:\.[\w!#$%&'*+/=?^`{|}~-]+)*@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z](?:[a-z\d-]{0,61}[a-z\d])$/i;

type CheckedEmail =
  | { readonly status: "valid"; readonly email: string; readonly emailKey: string }
  | { readonly status: "refused"; readonly rule: FieldRule; readonly emailKey: string };

/** Removes the spaces around an address and checks its form. `emailKey` is the same for all spellings of one address. */
// [impl:player-identity/fr-003#1]
export function checkEmail(text: string): CheckedEmail {
  const email = text.trim();
  const emailKey = email.toLowerCase();
  if (email === "") return { status: "refused", rule: "required", emailKey };
  if (email.length > MAX_LENGTH) return { status: "refused", rule: "too_long", emailKey };
  if (!FORM.test(email)) return { status: "refused", rule: "invalid", emailKey };
  return { status: "valid", email, emailKey };
}

/** Refuses an address that cannot be one, together with the problems of the other fields. */
export function requireEmail(
  text: string,
  others: readonly FieldError[] = [],
): { readonly email: string; readonly emailKey: string } {
  const checked = checkEmail(text);
  if (checked.status === "refused") {
    throw refuseFields([{ field: "email", rule: checked.rule }, ...others]);
  }
  checkFields(others);
  return checked;
}
