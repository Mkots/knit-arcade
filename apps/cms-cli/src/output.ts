import { TOKEN_PREFIX } from "@knit-arcade/contracts";

import type { Environment } from "./environment.ts";
import { type CliError, EXIT_CODES } from "./errors.ts";

/** What a command has to say. */
export interface Answer {
  /** For programs. */
  readonly value: unknown;
  /** For people. */
  readonly lines: readonly string[];
  /** Decides about the exit code of an answer that is only a success in parts. */
  readonly failure?: CliError;
}

type Streams = Pick<Environment, "writeOutput" | "writeError">;

const TOKEN_IN_TEXT = new RegExp(`${TOKEN_PREFIX}[\\w-]{16,}`, "gi");
/** Would change what a terminal shows. */
const UNSAFE = /[\p{Cc}\p{Bidi_Control}]/gu;

/** Writes to the standard output, and never a token, wherever it came from. */
export function printAnswer({ value, lines }: Answer, isJson: boolean, streams: Streams): void {
  streams.writeOutput(isJson ? `${conceal(toJson(value))}\n` : toText(lines));
}

/** For programs as an answer, and for people on the standard error. */
export function printFailure(error: CliError, isJson: boolean, streams: Streams): void {
  if (isJson) {
    printAnswer({ value: { error: describeFailure(error) }, lines: [] }, true, streams);
    return;
  }
  streams.writeError(toText(explainFailure(error)));
}

export function describeFailure({ code, message, details }: CliError) {
  return { code, message, ...details };
}

export function explainFailure({ message, details }: CliError): string[] {
  const { reasons = [], latest, publication } = details;
  return [
    `Error: ${message}`,
    ...reasons.map(
      ({ field, code, message: reason }) =>
        `  ${field === "" ? "" : `${field}: `}${reason} (${code})`,
    ),
    ...(latest === undefined
      ? []
      : [
          `  Version ${latest.version} was saved by ${latest.savedBy ?? "somebody"} at ${latest.savedAt}`,
        ]),
    ...(publication === undefined ? [] : [`  Publication: ${publication}`]),
  ];
}

export function exitCodeOf({ code }: CliError): number {
  return EXIT_CODES[code];
}

/** JSON in which a control character is escaped, so that a terminal can show it and nothing is lost. */
export function toJson(value: unknown, indent?: number): string {
  // What is left of them after `stringify` is inside of a text, except for the line breaks of the indentation.
  return JSON.stringify(value, null, indent).replace(UNSAFE, (character) =>
    character === "\n" ? character : `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/** Columns that are as wide as their longest value. */
export function toTable(
  header: readonly string[],
  rows: readonly (readonly string[])[],
): readonly string[] {
  const all = [header, ...rows];
  const widths = header.map((_, column) => Math.max(...all.map((row) => row[column]?.length ?? 0)));
  return all.map((row) =>
    row
      .map((cell, column) => cell.padEnd(widths[column] ?? 0))
      .join("  ")
      .trimEnd(),
  );
}

function toText(lines: readonly string[]): string {
  return lines.map((line) => `${conceal(line.replace(UNSAFE, "\u{fffd}"))}\n`).join("");
}

function conceal(text: string): string {
  return text.replace(TOKEN_IN_TEXT, "[token]");
}
