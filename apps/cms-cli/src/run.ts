import { setTimeout as pause } from "node:timers/promises";

import { Command, CommanderError } from "commander";

import { createClient } from "./client.ts";
import { addCommand, addExamples, addJson, type Context } from "./command.ts";
import { addAuthCommands } from "./commands/auth.ts";
import { addDocumentCommands, addKinds } from "./commands/documents.ts";
import { addPictureCommands } from "./commands/pictures.ts";
import { addPublicationCommands } from "./commands/publications.ts";
import type { Environment, Time } from "./environment.ts";
import { CliError, toCliError } from "./errors.ts";
import { exitCodeOf, printAnswer, printFailure } from "./output.ts";
import { readAddress, readToken } from "./sign-in.ts";

export type { Environment } from "./environment.ts";

const REAL_TIME: Time = {
  now: () => performance.now(),
  pause: async (milliseconds) => {
    await pause(milliseconds);
  },
};

const HELP_WIDTH = 100;

const NOTES = `
Environment:
  KNIT_CMS_TOKEN   the access token. It wins over the one that \`auth login\` stored
  KNIT_CMS_URL     the origin of the CMS, https://cms.knit-arcade.win by default

Exit codes, and the \`code\` of an error with --json:
  0  done
  1  unexpected
  2  invalid_input: wrong use, an unreadable file, or something that the CMS refuses
  3  unauthorized, forbidden: no valid token, or not enough rights
  4  not_found
  5  conflict: somebody saved meanwhile, or the picture is in use
  6  refused: the platform refused the publication
  7  unavailable: the CMS cannot be reached, and nothing was changed
  8  unknown_result: it may have happened. Look before you repeat it`;

/** Runs one command, such as `["picture", "list"]`, and returns the exit code. */
// [impl:cms-cli/fr-015#1]
export async function run(words: readonly string[], environment: Environment): Promise<number> {
  // Known before the words are parsed, because that can fail too.
  const isJson = hasJson(words);
  let exitCode = 0;
  let help = "";
  const context: Context = {
    environment,
    connect: async () => {
      const origin = readAddress(environment);
      const token = await readToken(environment, origin);
      return createClient({ origin, token, fetch: environment.fetch });
    },
    report: (answer) => {
      printAnswer(answer, isJson, environment);
      if (answer.failure !== undefined) exitCode = exitCodeOf(answer.failure);
    },
  };

  try {
    const program = createProgram(context, (text) => {
      help += text;
    });
    await program.parseAsync(words, { from: "user" });
    return exitCode;
  } catch (error) {
    if (!(error instanceof CommanderError)) return fail(toCliError(error), isJson, environment);
    const text = help.trimEnd();
    if (error.exitCode === 0) {
      const value = error.code === "commander.version" ? { version: text } : { help: text };
      printAnswer({ value, lines: text.split("\n") }, isJson, environment);
      return 0;
    }
    if (text !== "" && !isJson) environment.writeError(`${text}\n\n`);
    return fail(explainMisuse(error), isJson, environment);
  }
}

function hasJson(words: readonly string[]): boolean {
  const end = words.indexOf("--");
  return words.slice(0, end === -1 ? undefined : end).includes("--json");
}

function fail(error: CliError, isJson: boolean, environment: Environment): number {
  printFailure(error, isJson, environment);
  return exitCodeOf(error);
}

function explainMisuse({ code, message }: CommanderError): CliError {
  const text =
    code === "commander.help"
      ? "A command is missing"
      : message.replace(/^error: /, "").replaceAll("\n", " ");
  return new CliError("invalid_input", `${text}. --help shows what is possible`);
}

/** Nothing here ends the process or writes to it. */
function createProgram(context: Context, collectHelp: (text: string) => void): Command {
  const time = context.environment.time ?? REAL_TIME;
  const program = addJson(new Command("knit-cms"))
    .description(
      "Edit and publish the content of Knit Arcade: documents such as games, banners and pages, and their pictures",
    )
    .version(context.environment.version, "--version", "show the version of this tool")
    // `--version` after a command is the version of a document.
    .enablePositionalOptions()
    .exitOverride()
    .configureOutput({
      writeOut: collectHelp,
      writeErr: collectHelp,
      // The exception has the same text.
      outputError: () => undefined,
      getOutHelpWidth: () => HELP_WIDTH,
      getErrHelpWidth: () => HELP_WIDTH,
      getOutHasColors: () => false,
      getErrHasColors: () => false,
    })
    .addHelpText("after", NOTES);
  addExamples(
    program,
    "knit-cms kinds",
    'knit-cms picture upload cover.webp --alt "A sheep on a meadow" --json',
    "knit-cms doc create banners --file banner.json --json",
  );

  addAuthCommands(program, context);
  addKinds(program, context);
  const doc = addCommand(program, "doc", "Read, save and publish documents");
  addDocumentCommands(doc, context);
  addPublicationCommands(doc, context, time);
  addPictureCommands(program, context, time);
  return program;
}
