"use client";

import { tournamentCancelledSchema } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { type FormEvent, useState } from "react";

import { readInput } from "../panel/form.ts";
import { type Command, CommandDialog } from "./command-dialog.tsx";

const UUID = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";

/** Cancels a tournament. Its definition is edited and published like every other document. */
export function Tournaments() {
  const [command, setCommand] = useState<Command>();
  const [result, setResult] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResult("");
    setCommand(createCommand(readInput(event.currentTarget, "id")));
  };
  return (
    <>
      <form className="arcade__row" onSubmit={submit} aria-label="Cancel a tournament">
        <label>
          Identifier of the tournament
          <input name="id" required pattern={UUID} size={40} autoComplete="off" />
        </label>
        <Button buttonStyle="secondary" type="submit">
          Continue
        </Button>
      </form>
      <output>{result}</output>
      {command !== undefined && (
        <CommandDialog command={command} onClose={() => setCommand(undefined)} onDone={setResult} />
      )}
    </>
  );
}

const createCommand = (id: string): Command => ({
  title: "Cancel the tournament",
  address: `/api/platform/tournaments/${id}/cancel`,
  target: `Tournament ${id}`,
  effect: "It ends without prizes, and every player gets the entry back. This cannot be undone.",
  describe: (answer) =>
    `The tournament is cancelled. ${tournamentCancelledSchema.parse(answer).returnedEntries} entries were returned.`,
});
