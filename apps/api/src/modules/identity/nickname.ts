import { ADJECTIVES, NOUNS } from "./nickname-words.ts";

/** Two words and four digits, such as `WoollyOtter4821`. */
// [impl:player-identity/fr-005#1]
export function generateNickname(random: (size: number) => Buffer): string {
  const bytes = random(6);
  const adjective = ADJECTIVES[bytes.readUInt8(0) % ADJECTIVES.length] ?? "";
  const noun = NOUNS[bytes.readUInt8(1) % NOUNS.length] ?? "";
  const digits = String(bytes.readUInt32BE(2) % 10_000).padStart(4, "0");
  return `${adjective}${noun}${digits}`;
}
