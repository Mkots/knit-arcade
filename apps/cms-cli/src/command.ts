import { type Command, InvalidArgumentError } from "commander";
import { z } from "zod";

import type { Client } from "./client.ts";
import type { Environment } from "./environment.ts";
import type { Answer } from "./output.ts";

/** What each command gets. */
export interface Context {
  readonly environment: Environment;
  /** A client with the address and the token of the user. */
  readonly connect: () => Promise<Client>;
  /** Called at most once. */
  readonly report: (answer: Answer) => void;
}

/** Each command knows `--json`, so its help shows it. The output itself is chosen in `run`. */
export function addCommand(parent: Command, usage: string, description: string): Command {
  return addJson(parent.command(usage).description(description));
}

export function addJson(command: Command): Command {
  return command.option(
    "--json",
    "write one JSON value to the standard output, also for a failure",
  );
}

export function addExamples(command: Command, ...examples: readonly string[]): Command {
  return command.addHelpText(
    "after",
    `\nExamples:\n${examples.map((line) => `  $ ${line}`).join("\n")}`,
  );
}

export function addPaging(command: Command): Command {
  return command
    .option("--limit <n>", "how many at once, at most 100", readLimit, 20)
    .option("--page <n>", "which page, from 1", readPositive, 1);
}

export interface Paging {
  readonly limit: number;
  readonly page: number;
}

/** A page as Payload answers it. */
export function pageSchema<Item extends z.ZodType>(item: Item) {
  return z.object({
    docs: z.array(item),
    totalDocs: z.int(),
    page: z.int(),
    totalPages: z.int(),
  });
}

export const describePage = ({ page, totalPages, total }: Record<string, unknown>) =>
  `Page ${String(page)} of ${String(totalPages)}, ${String(total)} in total`;

export const readPositive = (value: string) => readInteger(value, 1);
export const readSeconds = (value: string) => readInteger(value, 0);
const readLimit = (value: string) => readInteger(value, 1, 100);

function readInteger(value: string, min: number, max = 2_147_483_647): number {
  const number = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  if (number >= min && number <= max) return number;
  throw new InvalidArgumentError(`It has to be a whole number from ${min} to ${max}.`);
}

export function readId(value: string): string {
  if (z.guid().safeParse(value).success) return value.toLowerCase();
  throw new InvalidArgumentError("It has to be an identifier as the CMS shows it, a UUID.");
}

/** A kind becomes a part of an address, so nothing else may be in it. */
export function readKind(value: string): string {
  if (/^[a-z]+(?:-[a-z]+)*$/.test(value)) return value;
  throw new InvalidArgumentError("It has to be a name that `knit-cms kinds` shows.");
}

/** The CMS only takes times in UTC. */
export function readInstant(value: string): string {
  const { data } = z.iso.datetime({ offset: true }).safeParse(value);
  if (data !== undefined) return new Date(data).toISOString();
  throw new InvalidArgumentError(
    "It has to be a time in ISO 8601 with a zone, such as 2027-01-31T18:00:00+01:00.",
  );
}
