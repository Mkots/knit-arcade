"use client";

import { type FoundPlayer, foundPlayerSchema, type Permission } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { type FormEvent, useState } from "react";

import { readInput } from "../panel/form.ts";
import { post } from "../panel/post.ts";
import { Player } from "./player.tsx";

interface Search {
  readonly by: string;
  readonly value: string;
}

/** Finds one player by an exact value. There is no list of all players. */
export function Players({ permissions }: { readonly permissions: readonly Permission[] }) {
  const { search, player, problem, isSearching } = useSearch();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void search({ by: readInput(form, "by"), value: readInput(form, "value").trim() });
  };
  return (
    <>
      <form className="arcade__row" onSubmit={submit} aria-label="Find a player">
        <label>
          By
          <select name="by">
            <option value="nickname">Nickname</option>
            {permissions.includes("players.email") && <option value="email">Email address</option>}
            <option value="accountId">Account identifier</option>
          </select>
        </label>
        <label>
          Exact value
          <input name="value" required maxLength={254} size={40} autoComplete="off" />
        </label>
        <Button buttonStyle="secondary" type="submit" disabled={isSearching}>
          Find
        </Button>
      </form>
      {problem !== undefined && <p role="alert">{problem}</p>}
      {player !== undefined && (
        <Player
          key={player.accountId}
          player={player}
          permissions={permissions}
          onChanged={() => void search({ by: "accountId", value: player.accountId })}
        />
      )}
    </>
  );
}

function useSearch() {
  const [player, setPlayer] = useState<FoundPlayer>();
  const [problem, setProblem] = useState<string>();
  const [isSearching, setIsSearching] = useState(false);
  const search = async (values: Search) => {
    setIsSearching(true);
    setProblem(undefined);
    // An address that is searched for stands in no address of a page and in no log.
    const answer = await post("/api/platform/players/search", values);
    setIsSearching(false);
    setPlayer(answer.status === "done" ? foundPlayerSchema.parse(answer.body) : undefined);
    if (answer.status === "failed") setProblem(answer.problem);
  };
  return { search, player, problem, isSearching };
}
