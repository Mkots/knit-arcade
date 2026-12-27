"use client";

import { adjustmentAnswerSchema, blockAnswerSchema } from "@knit-arcade/contracts";
import { useState } from "react";

import { readTime, showTime, TimeInput } from "../panel/time.tsx";
import { CommandDialog } from "./command-dialog.tsx";

export type PlayerCommand = "block" | "unblock" | "adjust";

interface DialogProps {
  readonly player: { readonly accountId: string; readonly name: string };
  readonly onDone: (result: string) => void;
  readonly onClose: () => void;
}

const DIALOGS = { block: BlockDialog, unblock: UnblockDialog, adjust: AdjustmentDialog } as const;

export function PlayerCommandDialog({
  command,
  ...props
}: DialogProps & { readonly command: PlayerCommand }) {
  const Dialog = DIALOGS[command];
  return <Dialog {...props} />;
}

const addressOf = ({ accountId }: DialogProps["player"], command: string) =>
  `/api/platform/players/${accountId}/${command}`;

function BlockDialog({ player, ...events }: DialogProps) {
  const [end, setEnd] = useState("");
  const endsAt = readTime(end);
  return (
    <CommandDialog
      {...events}
      command={{
        title: "Block the player",
        address: addressOf(player, "block"),
        target: player.name,
        effect: `The player is signed out and cannot sign in ${endsAt === null ? "until somebody lifts the block" : `before ${showTime(endsAt)}`}. A block that is in force is replaced.`,
        content: { endsAt },
        describe: (answer) => {
          const { endsAt: until } = blockAnswerSchema.parse(answer);
          return `${player.name} is blocked ${until === null ? "without an end" : `until ${showTime(until)}`}`;
        },
      }}
    >
      <TimeInput label="Ends at (UTC), empty for no end" value={end} onChange={setEnd} />
    </CommandDialog>
  );
}

function UnblockDialog({ player, ...events }: DialogProps) {
  return (
    <CommandDialog
      {...events}
      command={{
        title: "Lift the block of the player",
        address: addressOf(player, "unblock"),
        target: player.name,
        effect: "The player can sign in and play again at once.",
        describe: () => `The block of ${player.name} is lifted`,
      }}
    />
  );
}

function AdjustmentDialog({ player, ...events }: DialogProps) {
  const [currency, setCurrency] = useState("beads");
  const [amount, setAmount] = useState("");
  return (
    <CommandDialog
      {...events}
      command={{
        title: "Adjust the balance",
        address: addressOf(player, "adjustments"),
        target: player.name,
        effect: describeAdjustment(Number(amount), currency),
        content: { currency, amount: Number(amount) },
        describe: (answer) => {
          const { balanceAfter, currency: adjusted } = adjustmentAnswerSchema.parse(answer);
          return `${player.name} has ${balanceAfter} ${adjusted} now`;
        },
      }}
    >
      <label>
        Currency
        <select value={currency} onChange={(event) => setCurrency(event.currentTarget.value)}>
          <option>beads</option>
          <option>stitches</option>
        </select>
      </label>
      <label>
        Amount, negative to take away
        <input
          type="number"
          step={1}
          required
          value={amount}
          onChange={(event) => setAmount(event.currentTarget.value)}
        />
      </label>
    </CommandDialog>
  );
}

function describeAdjustment(amount: number, currency: string): string {
  if (!Number.isInteger(amount) || amount === 0) return "The balance changes by the amount below.";
  return amount > 0
    ? `The player gets ${amount} ${currency}.`
    : `The player loses ${-amount} ${currency}.`;
}
