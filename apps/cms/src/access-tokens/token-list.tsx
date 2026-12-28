"use client";

import { Button } from "@payloadcms/ui";
import { useId, useRef, useState } from "react";

import { showTime } from "../panel/time.tsx";
import { type Column, Table } from "../views/listing.tsx";
import type { ListedTokens, Token } from "./page.tsx";
import { RevokeDialog } from "./revoke-dialog.tsx";

interface TokenListProps {
  readonly listed: ListedTokens | undefined;
  readonly problem: string | undefined;
  readonly showsOwners: boolean;
  readonly onRefresh: () => void;
  readonly onLoadOlder: () => void;
}

export function TokenList(props: TokenListProps) {
  const { listed, problem, showsOwners, onRefresh, onLoadOlder } = props;
  const heading = useId();
  const status = useRef<HTMLOutputElement>(null);
  const [chosen, setChosen] = useState<Token>();
  const [result, setResult] = useState("");

  return (
    <section aria-labelledby={heading}>
      <h2 id={heading}>Tokens</h2>
      <output ref={status} tabIndex={-1}>
        {result}
      </output>
      {problem !== undefined && (
        <div role="alert">
          <p>{problem}</p>
          <Button buttonStyle="secondary" onClick={onRefresh}>
            Ask again
          </Button>
        </div>
      )}
      {listed?.tokens.length === 0 && <p>There are no tokens.</p>}
      {listed !== undefined && listed.tokens.length > 0 && (
        <Table
          title="Tokens"
          entries={listed.tokens}
          keyOf={({ id }) => id}
          columns={createColumns(listed.at, showsOwners, setChosen)}
        />
      )}
      {listed?.hasOlder === true && (
        <Button buttonStyle="secondary" onClick={onLoadOlder}>
          Load older tokens
        </Button>
      )}
      {chosen !== undefined && (
        <RevokeDialog
          token={chosen}
          onClose={() => setChosen(undefined)}
          onDone={(done) => {
            setResult(done);
            // The button that opened the dialog disappears with the new list.
            status.current?.focus();
            onRefresh();
          }}
        />
      )}
    </section>
  );
}

const OWNER: Column<Token> = {
  title: "Administrator",
  show: ({ administrator }) =>
    typeof administrator === "string" ? <small>{administrator}</small> : administrator.name,
};

function createColumns(
  now: Date,
  showsOwners: boolean,
  revoke: (token: Token) => void,
): readonly Column<Token>[] {
  return [
    { title: "Name", show: ({ name }) => name },
    ...(showsOwners ? [OWNER] : []),
    // Before the wide columns, so that nobody has to scroll to the button.
    { title: "State", show: (token) => describeState(token, now) },
    {
      title: "Action",
      show: (token) =>
        describeState(token, now) === "Active" && (
          <Button
            buttonStyle="secondary"
            aria-label={`Revoke ${token.name}`}
            onClick={() => revoke(token)}
          >
            Revoke
          </Button>
        ),
    },
    { title: "Permissions", show: ({ permissions }) => permissions.join(", ") },
    { title: "Created", show: ({ createdAt }) => showTime(createdAt) },
    { title: "Expires", show: ({ expiresAt }) => showTime(expiresAt) },
    {
      title: "Last use",
      show: ({ lastUsedAt }) => (typeof lastUsedAt === "string" ? showTime(lastUsedAt) : "Never"),
    },
  ];
}

function describeState({ revokedAt, expiresAt }: Token, now: Date): string {
  if (typeof revokedAt === "string") return `Revoked on ${showTime(revokedAt)}`;
  return new Date(expiresAt) <= now ? "Expired" : "Active";
}
