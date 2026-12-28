import { constants } from "node:fs";
import { access, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { buffer } from "node:stream/consumers";

import { z } from "zod";

import type { Environment } from "./environment.ts";
import { CliError } from "./errors.ts";

const STANDARD_INPUT = "-";

const PROBLEMS: Readonly<Record<string, string>> = {
  ENOENT: "does not exist",
  ENOTDIR: "does not exist",
  EACCES: "may not be read",
  EPERM: "may not be read",
  EISDIR: "is a directory",
};

/** Reads JSON from a file, or from the standard input for `-`. */
export async function readJson(
  { standardInput, workingDirectory }: Pick<Environment, "standardInput" | "workingDirectory">,
  path: string,
): Promise<unknown> {
  const isStandardInput = path === STANDARD_INPUT;
  const name = isStandardInput ? "The standard input" : path;
  const content = isStandardInput
    ? await buffer(standardInput)
    : await readLocalFile(resolve(workingDirectory, path), path);
  return parseJson(decode(content, name), name);
}

/** The content of a file, or a failure that calls it by the name that the user gave. */
export async function readLocalFile(path: string, name: string): Promise<Buffer<ArrayBuffer>> {
  try {
    return await readFile(path);
  } catch (error) {
    throw new CliError("invalid_input", `${name} ${describeProblem(error)}`);
  }
}

/** Why a file cannot be read, or nothing. */
export async function findProblem(path: string): Promise<string | undefined> {
  try {
    if (!(await stat(path)).isFile()) return "is no file";
    await access(path, constants.R_OK);
    return undefined;
  } catch (error) {
    return describeProblem(error);
  }
}

function describeProblem(error: unknown): string {
  const { data } = z.object({ code: z.string() }).safeParse(error);
  return PROBLEMS[data?.code ?? ""] ?? "cannot be read";
}

function decode(content: Buffer, name: string): string {
  try {
    // Without the mark of the byte order, which `JSON.parse` would refuse.
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    throw new CliError("invalid_input", `${name} is not UTF-8`);
  }
}

function parseJson(text: string, name: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new CliError(
      "invalid_input",
      `${name} is no valid JSON at ${findPlace(text, error.message)}`,
    );
  }
}

/** Node.js names the place of most errors, but neither that of an unexpected character nor that of an early end. */
function findPlace(text: string, message: string): string {
  const named = /at position (\d+)/.exec(message)?.[1];
  const position = named === undefined ? findUnexpected(text) : Number(named);
  const before = text.slice(0, position).split("\n");
  const place = `line ${before.length}, column ${(before.at(-1) ?? "").length + 1}`;
  return position === text.length ? `${place}: it ends too early` : place;
}

/** The first character that cannot follow, which is where the shortest beginning with this error ends. */
function findUnexpected(text: string): number {
  let fine = 0;
  let broken = text.length + 1;
  while (broken - fine > 1) {
    const middle = Math.floor((fine + broken) / 2);
    if (isUnexpected(text.slice(0, middle))) broken = middle;
    else fine = middle;
  }
  return broken - 1;
}

function isUnexpected(beginning: string): boolean {
  try {
    JSON.parse(beginning);
    return false;
  } catch (error) {
    return error instanceof SyntaxError && error.message.startsWith("Unexpected token");
  }
}
