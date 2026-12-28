"use client";

import type { Permission } from "@knit-arcade/contracts";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";

import { read } from "../panel/post.ts";
import { IssueForm } from "./issue-form.tsx";
import { TokenList } from "./token-list.tsx";

/** What a person may do with tokens: create their own, and see and revoke those that the CMS shows them. */
export function AccessTokens({ permissions }: { readonly permissions: readonly Permission[] }) {
  const { listed, problem, refresh, loadOlder } = useTokens();
  return (
    <>
      <p>
        A program signs in to the CMS with a token, for example the tool <code>knit-cms</code>. It
        only reaches documents and pictures, and never more than you may do yourself.
      </p>
      <IssueForm permissions={permissions} onSent={refresh} />
      <TokenList
        listed={listed}
        problem={problem}
        showsOwners={permissions.includes("administrators.manage")}
        onRefresh={refresh}
        onLoadOlder={loadOlder}
      />
    </>
  );
}

const PAGE_SIZE = 100;

const pageSchema = z.object({
  docs: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      // Only the identifier, if the account is not readable for this person.
      administrator: z.union([z.string(), z.object({ id: z.string(), name: z.string() })]),
      permissions: z.array(z.string()),
      createdAt: z.string(),
      expiresAt: z.string(),
      lastUsedAt: z.string().nullish(),
      revokedAt: z.string().nullish(),
    }),
  ),
  hasNextPage: z.boolean(),
});

export type Token = z.infer<typeof pageSchema>["docs"][number];

export interface ListedTokens {
  readonly tokens: readonly Token[];
  readonly hasOlder: boolean;
  /** The moment for which the states are true. */
  readonly at: Date;
}

function useTokens() {
  // The question is an object, so that the same one can be asked again.
  const [question, setQuestion] = useState({ limit: PAGE_SIZE });
  const [listed, setListed] = useState<ListedTokens>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    let isCurrent = true;
    const ask = async () => {
      const answer = await read(
        `/api/access-tokens?depth=1&sort=-createdAt&limit=${question.limit}`,
      );
      if (!isCurrent) return;
      if (answer.status === "failed") {
        setProblem(answer.problem);
        return;
      }
      const { docs, hasNextPage } = pageSchema.parse(answer.body);
      setProblem(undefined);
      setListed({ tokens: docs, hasOlder: hasNextPage, at: new Date() });
    };
    void ask();
    return () => {
      isCurrent = false;
    };
  }, [question]);

  return {
    listed,
    problem,
    refresh: useCallback(() => setQuestion((before) => ({ ...before })), []),
    loadOlder: () => setQuestion(({ limit }) => ({ limit: limit + PAGE_SIZE })),
  };
}
