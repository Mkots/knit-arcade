import type { Readable } from "node:stream";

/** Everything that the tool needs from outside, so that a test needs no process. */
export interface Environment {
  readonly variables: Readonly<Record<string, string | undefined>>;
  readonly fetch: typeof fetch;
  readonly standardInput: Readable;
  /** Whether a person can answer a question. */
  readonly isInteractive: boolean;
  /** Reads a line that the terminal does not show. */
  readonly askSecret: (question: string) => Promise<string>;
  readonly writeOutput: (text: string) => void;
  readonly writeError: (text: string) => void;
  readonly workingDirectory: string;
  readonly homeDirectory: string;
  readonly version: string;
}

/** Runs one command, such as `["picture", "list"]`, and returns the exit code. */
export async function run(words: readonly string[], { writeError }: Environment): Promise<number> {
  writeError(`Unknown command: ${words.join(" ")}\n`);
  return 2;
}
