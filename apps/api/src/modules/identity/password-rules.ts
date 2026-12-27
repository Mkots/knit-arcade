import type { FieldRule } from "@knit-arcade/contracts";

import { COMMON_PASSWORDS } from "./common-passwords.ts";

const MIN_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

/** The number of characters as a person counts them, whatever way the keyboard composed them. */
export function countCharacters(password: string): number {
  return Array.from(password.normalize("NFC")).length;
}

/** Returns the rule that a new password breaks. This is the only place that decides about it. */
// [impl:player-identity/fr-004#1]
export function findBrokenRule(password: string, emailKey: string): FieldRule | undefined {
  const length = countCharacters(password);
  if (length === 0) return "required";
  if (length < MIN_LENGTH) return "too_short";
  if (length > MAX_PASSWORD_LENGTH) return "too_long";
  const comparable = password.normalize("NFC").toLowerCase();
  if (COMMON_PASSWORDS.has(comparable)) return "common";
  return comparable === emailKey ? "equals_email" : undefined;
}
