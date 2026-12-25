const REDACTED = "[redacted]";

/** What a message of an error may contain by accident. The order matters: an address may contain the others. */
const PATTERNS: readonly (readonly [pattern: RegExp, replacement: string])[] = [
  // The name and the password in an address, and everything after its path.
  [/(\b[a-z][a-z\d+.-]*:\/\/)[^\s/@]+@/gi, `$1${REDACTED}@`],
  [/(\b[a-z][a-z\d+.-]*:\/\/[^\s?#"']*)[?#][^\s"']*/gi, `$1?${REDACTED}`],
  [/\b(bearer|basic)\s+[\w.~+/=-]+/gi, `$1 ${REDACTED}`],
  [/\b((?:set-)?cookie|authorization)(["']?\s*[:=]\s*).*/gi, `$1$2${REDACTED}`],
  [
    /([\w-]*(?:password|passwd|secret|token|session|credential|api[_-]?key)[\w-]*["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&}]+)/gi,
    `$1${REDACTED}`,
  ],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, REDACTED],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, REDACTED],
  // An address of version 6 has two colons in a row, or eight groups.
  [/(?<![\w:])(?:[\da-f]{1,4}:){7}[\da-f]{1,4}(?![\w:])/gi, REDACTED],
  [
    /(?<![\w:])(?:[\da-f]{1,4}(?::[\da-f]{1,4})*)?::(?:[\da-f]{1,4}(?::[\da-f]{1,4})*)?(?![\w:])/gi,
    REDACTED,
  ],
  // Tokens and keys are long and have digits. Words are not.
  [/(?<![\w-])(?=[\w-]*\d)[\w-]{24,}(?:\.[\w-]+)*/g, REDACTED],
];

/** Replaces credentials and addresses of people in a text. */
export function redact(text: string): string {
  let result = text;
  for (const [pattern, replacement] of PATTERNS) result = result.replace(pattern, replacement);
  return result;
}
