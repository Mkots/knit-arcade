import { type GameSession, openGameSessionsSchema } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { z } from "zod";

import { askPlatform } from "../gateway/ask-platform.ts";

/** The part of the answer of the wallet that decides about stakes. */
const walletSchema = z.object({ beads: z.int().nonnegative() });

interface PlayerState {
  readonly beads: number;
  /** The open paid session, whatever its game is. */
  readonly session: GameSession | undefined;
}

const root = getRouteApi("__root__");

/** Whether a page belongs to a guest or a player. During a failure, nobody knows. */
export function useVisitorKind(): "guest" | "player" | "unknown" {
  return root.useLoaderData({
    select: ({ visitor }) => {
      if (visitor.status === "unavailable") return "unknown";
      return visitor.account === null ? "guest" : "player";
    },
  });
}

/** What decides which stakes a player can choose. Nothing of it is kept for another page, because each session changes it. */
export function usePlayerState({ enabled }: { readonly enabled: boolean }) {
  return useQuery({
    queryKey: ["launch-panel"],
    queryFn: ({ signal }) => readPlayerState(signal),
    enabled,
    gcTime: 0,
    retry: false,
    // Without a connection, it says so instead of waiting.
    networkMode: "always",
  });
}

async function readPlayerState(signal: AbortSignal): Promise<PlayerState> {
  const [{ beads }, { sessions }] = await Promise.all([
    askPlatform("/wallet", { schema: walletSchema, signal }),
    askPlatform("/game-sessions?state=open", { schema: openGameSessionsSchema, signal }),
  ]);
  return { beads, session: sessions[0] };
}
