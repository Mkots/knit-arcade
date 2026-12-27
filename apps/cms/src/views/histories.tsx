"use client";

import { adminSessionsSchema, adminTransactionsSchema } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { z } from "zod";

import { showTime } from "../panel/time.tsx";
import { type Column, DAYS, Listing, useLoad } from "./listing.tsx";

/** The CMS adds the names of the administrators who corrected something. */
const transactionsSchema = adminTransactionsSchema
  .extend({ administrators: z.record(z.string(), z.string()) })
  .transform(({ entries, next, administrators }) => ({
    entries: entries.map(({ administratorId, ...entry }) =>
      Object.assign(entry, {
        administrator:
          administratorId === null ? "" : (administrators[administratorId] ?? administratorId),
      }),
    ),
    next,
  }));
type Transaction = z.infer<typeof transactionsSchema>["entries"][number];
type Session = z.infer<typeof adminSessionsSchema>["entries"][number];

const TRANSACTION_COLUMNS: readonly Column<Transaction>[] = [
  { title: "Time", show: ({ at }) => showTime(at) },
  { title: "Kind", show: ({ kind }) => kind },
  { title: "Amount", show: ({ amount, currency }) => `${showSigned(amount)} ${currency}` },
  { title: "Balance", show: ({ balanceAfter }) => balanceAfter },
  { title: "Belongs to", show: ({ reference: { type, id } }) => `${type} ${id}` },
  { title: "Administrator", show: ({ administrator }) => administrator },
  { title: "Reason", show: ({ reason }) => reason },
];

interface TransactionsProps {
  readonly accountId: string;
  /** Only the transactions of this session or tournament. Empty for all. */
  readonly referenceId: string;
}

export function Transactions({ accountId, referenceId }: TransactionsProps) {
  const load = useLoad(`/api/platform/players/${accountId}/transactions`, transactionsSchema);
  return (
    <Listing
      title="Transactions"
      filters={[
        ...DAYS,
        { name: "kind", label: "Kind" },
        { name: "referenceId", label: "Identifier of what it belongs to" },
      ]}
      initialValues={{ referenceId }}
      load={load}
      // A transaction of both currencies has two entries.
      keyOf={({ id, currency }) => `${id} ${currency}`}
      columns={TRANSACTION_COLUMNS}
      empty="There are no transactions."
    />
  );
}

const SESSION_COLUMNS: readonly Column<Session>[] = [
  { title: "Charged", show: ({ chargedAt }) => showTime(chargedAt) },
  { title: "Started", show: ({ startedAt }) => startedAt && showTime(startedAt) },
  { title: "Ended", show: ({ endedAt }) => endedAt && showTime(endedAt) },
  { title: "Game", show: ({ gameId }) => gameId },
  { title: "State", show: ({ state, failure }) => [state, failure].filter(Boolean).join(", ") },
  { title: "Stake", show: ({ stake }) => stake },
  {
    title: "Continues",
    show: ({ continuesPaid, continuesApplied }) =>
      `${continuesPaid} paid, ${continuesApplied ?? "?"} used`,
  },
  { title: "Score", show: ({ score }) => score },
  { title: "Performance", show: ({ performance }) => performance },
  { title: "Payout", show: ({ payout }) => payout },
  { title: "Refund", show: ({ refund }) => refund },
];

const linkTransactions = (open: (sessionId: string) => void): Column<Session> => ({
  title: "Transactions",
  show: ({ id, chargedAt }) => (
    <Button
      buttonStyle="secondary"
      aria-label={`Show transactions of the session of ${showTime(chargedAt)}`}
      onClick={() => open(id)}
    >
      Show
    </Button>
  ),
});

interface SessionsProps {
  readonly accountId: string;
  /** Opens the transactions of a session. Left out without the right to read them. */
  readonly onTransactions?: (sessionId: string) => void;
}

export function Sessions({ accountId, onTransactions }: SessionsProps) {
  const load = useLoad(`/api/platform/players/${accountId}/sessions`, adminSessionsSchema);
  return (
    <Listing
      title="Sessions"
      filters={[...DAYS, { name: "gameId", label: "Game" }]}
      load={load}
      keyOf={({ id }) => id}
      columns={
        onTransactions === undefined
          ? SESSION_COLUMNS
          : [...SESSION_COLUMNS, linkTransactions(onTransactions)]
      }
      empty="There are no sessions."
    />
  );
}

const showSigned = (amount: number) => (amount > 0 ? `+${amount}` : String(amount));
