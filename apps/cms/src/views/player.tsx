"use client";

import type { FoundPlayer, Permission } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { useState } from "react";

import { showTime } from "../panel/time.tsx";
import { Sessions, Transactions } from "./histories.tsx";
import { type PlayerCommand, PlayerCommandDialog } from "./player-commands.tsx";

interface PlayerProps {
  readonly player: FoundPlayer;
  readonly permissions: readonly Permission[];
  /** After a command, what is shown is asked again. */
  readonly onChanged: () => void;
}

export function Player({ player, permissions, onChanged }: PlayerProps) {
  const [command, setCommand] = useState<PlayerCommand>();
  const [result, setResult] = useState("");
  // Every command makes the histories start again.
  const [round, setRound] = useState(0);
  const { accountId, state } = player;
  const name = nameOf(player);
  const blocking = state === "blocked" ? (["block", "unblock"] as const) : (["block"] as const);
  const commands: readonly PlayerCommand[] = [
    ...(permissions.includes("players.block") ? blocking : []),
    ...(permissions.includes("wallets.adjust") ? (["adjust"] as const) : []),
  ];
  return (
    <section aria-label={`Player ${name}`}>
      <h2>{name}</h2>
      <Facts player={player} />
      <div className="arcade__row">
        {state !== "deleted" &&
          commands.map((each) => (
            <Button key={each} buttonStyle="secondary" onClick={() => setCommand(each)}>
              {COMMAND_NAMES[each]}
            </Button>
          ))}
      </div>
      <output>{result}</output>
      {command !== undefined && (
        <PlayerCommandDialog
          command={command}
          player={{ accountId, name }}
          onClose={() => setCommand(undefined)}
          onDone={(done) => {
            setResult(done);
            setRound((before) => before + 1);
            onChanged();
          }}
        />
      )}
      <Histories key={round} accountId={accountId} permissions={permissions} />
    </section>
  );
}

const COMMAND_NAMES = {
  block: "Block",
  unblock: "Lift the block",
  adjust: "Adjust a balance",
} as const satisfies Readonly<Record<PlayerCommand, string>>;

const nameOf = ({ nickname, accountId }: FoundPlayer) => nickname ?? `Deleted player ${accountId}`;

function Facts({ player }: { readonly player: FoundPlayer }) {
  const facts = [
    ["Account", player.accountId],
    ["State", describeState(player)],
    ["Registered", player.registeredAt === null ? undefined : showTime(player.registeredAt)],
    ["Email address", describeEmail(player)],
    ["Beads", player.balances?.beads],
    ["Stitches", player.balances?.stitches],
    ["Level", player.level],
  ] as const;
  return (
    <dl>
      {facts.map(
        ([title, value]) =>
          value !== undefined && (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

function describeState({ state, block }: FoundPlayer): string {
  if (block === null) return state;
  const end = block.endsAt === null ? "without an end" : `until ${showTime(block.endsAt)}`;
  return `${state} since ${showTime(block.since)} ${end}. ${block.reason}`;
}

function describeEmail({ email }: FoundPlayer): string | undefined {
  if (email === null || email === undefined) return undefined;
  return `${email.address} (${email.confirmed ? "confirmed" : "not confirmed"})`;
}

interface HistoriesProps {
  readonly accountId: string;
  readonly permissions: readonly Permission[];
}

/** Opening a history leaves an entry in the audit, so each of them waits for a click. */
function Histories({ accountId, permissions }: HistoriesProps) {
  const [transactionsOf, setTransactionsOf] = useState<string>();
  const [showsSessions, setShowsSessions] = useState(false);
  const mayReadWallet = permissions.includes("wallets.read");
  return (
    <>
      <div className="arcade__row">
        {mayReadWallet && (
          <Button buttonStyle="secondary" onClick={() => setTransactionsOf("")}>
            Show transactions
          </Button>
        )}
        {permissions.includes("sessions.read") && (
          <Button buttonStyle="secondary" onClick={() => setShowsSessions(true)}>
            Show sessions
          </Button>
        )}
      </div>
      {showsSessions && (
        <Sessions
          accountId={accountId}
          {...(mayReadWallet ? { onTransactions: setTransactionsOf } : {})}
        />
      )}
      {transactionsOf !== undefined && (
        <Transactions key={transactionsOf} accountId={accountId} referenceId={transactionsOf} />
      )}
    </>
  );
}
