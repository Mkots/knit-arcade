"use client";

import { partStateSchema, switchesSchema } from "@knit-arcade/contracts";
import type { PartState } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { useCallback, useEffect, useState } from "react";

import { read } from "../panel/post.ts";
import { showTime } from "../panel/time.tsx";
import { type Command, CommandDialog } from "./command-dialog.tsx";

const NAMES = {
  registration: "Registration",
  paid_sessions: "New paid sessions",
  tournament_entries: "Tournament entries",
  shop: "Purchases in the shop",
  exchange: "Exchange",
} as const satisfies Readonly<Record<PartState["part"], string>>;

/** The parts of the arcade that can be stopped. What began before ends as usual. */
export function Switches({ mayChange }: { readonly mayChange: boolean }) {
  const { parts, problem, refresh } = useParts();
  const [command, setCommand] = useState<Command>();
  const [result, setResult] = useState("");

  return (
    <>
      <output>{result}</output>
      {problem !== undefined && (
        <div role="alert">
          <p>{problem}</p>
          <Button buttonStyle="secondary" onClick={refresh}>
            Ask again
          </Button>
        </div>
      )}
      <ul>
        {parts?.map((state) => (
          <li key={state.part}>
            <h2>{NAMES[state.part]}</h2>
            <p>{describeState(state)}</p>
            {mayChange && (
              <Button buttonStyle="secondary" onClick={() => setCommand(createCommand(state))}>
                {createTitle(state)}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {command !== undefined && (
        <CommandDialog
          command={command}
          onClose={() => setCommand(undefined)}
          onDone={(done) => {
            setResult(done);
            refresh();
          }}
        />
      )}
    </>
  );
}

const createTitle = ({ part, open }: PartState) => `Switch ${open ? "off" : "on"}: ${NAMES[part]}`;

function describeState({ open, changedAt, reason }: PartState): string {
  const state = open ? "On" : "Off";
  return changedAt === null ? state : `${state} since ${showTime(changedAt)}. ${reason ?? ""}`;
}

function createCommand(state: PartState): Command {
  const { part, open } = state;
  return {
    title: createTitle(state),
    address: `/api/platform/switches/${part}`,
    target: NAMES[part],
    effect: open
      ? "Within 5 seconds, players can start nothing new here. What has begun ends as usual."
      : "Within 5 seconds, players can use this again.",
    content: { open: !open },
    describe: (answer) =>
      `${NAMES[part]}: ${partStateSchema.parse(answer).open ? "switched on" : "switched off"}`,
  };
}

function useParts() {
  const [parts, setParts] = useState<readonly PartState[]>();
  const [problem, setProblem] = useState<string>();
  const load = useCallback(async () => {
    const answer = await read("/api/platform/switches");
    const isDone = answer.status === "done";
    setParts(isDone ? switchesSchema.parse(answer.body).parts : undefined);
    setProblem(isDone ? undefined : answer.problem);
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [load]);
  return { parts, problem, refresh: () => void load() };
}
