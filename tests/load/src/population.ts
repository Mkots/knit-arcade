import { setTimeout as sleep } from "node:timers/promises";

import { type PlayDependencies, type PlayedSession, type Player, playSession } from "./player.ts";

interface PopulationOptions {
  readonly players: readonly Player[];
  /** The players begin one after the other during this time. */
  readonly rampMs: number;
  /** How long a player waits after a session, or after a start that was refused for this reason. */
  readonly choosePauseMs: (refused: string | undefined) => number;
  readonly dependencies: Omit<PlayDependencies, "signal" | "recorder"> & {
    readonly recorder: Omit<PlayDependencies["recorder"], "session">;
  };
}

/** A session together with who played it. */
export interface OwnedSession {
  readonly player: Player;
  readonly session: PlayedSession;
}

export interface Population {
  /** Every session that was charged, the latest one last. */
  readonly sessions: readonly OwnedSession[];
  /** Holds these players back after their present session. Resolves when none of them plays. */
  readonly hold: (players: readonly Player[]) => Promise<void>;
  /** Lets these players start at this moment, or everybody who is held back. */
  readonly release: (players?: readonly Player[]) => void;
  /** Everybody leaves the game. Resolves when all sessions have their end. */
  readonly stop: () => Promise<void>;
}

/** Players who start a session, play it, wait, and start the next one, until they are stopped. */
export function startPopulation(options: PopulationOptions): Population {
  const { players, rampMs, choosePauseMs, dependencies } = options;
  const leaving = new AbortController();
  const { signal } = leaving;
  const sessions: OwnedSession[] = [];
  const held = new Map<Player, Gate>();

  const wait = async (ms: number): Promise<void> => {
    await sleep(ms, undefined, { signal }).catch(() => {});
  };
  const passGate = async (player: Player): Promise<void> => {
    const gate = held.get(player);
    gate?.arrived.resolve();
    await gate?.opened.promise;
  };
  const live = async (player: Player, index: number): Promise<void> => {
    await wait((rampMs * index) / players.length);
    const recorder = {
      ...dependencies.recorder,
      session: (session: PlayedSession) => {
        sessions.push({ player, session });
      },
    };
    // Each step has to wait for the one before.
    /* oxlint-disable no-await-in-loop */
    while (!signal.aborted) {
      const { refused } = await playSession(player, { ...dependencies, recorder, signal });
      if (!held.has(player)) await wait(choosePauseMs(refused));
      await passGate(player);
    }
    /* oxlint-enable no-await-in-loop */
  };
  const lives = players.map(live);
  const release = (chosen: readonly Player[] = [...held.keys()]): void => {
    for (const player of chosen) {
      held.get(player)?.opened.resolve();
      held.delete(player);
    }
  };
  return {
    sessions,
    release,
    hold: async (chosen) => {
      await Promise.all(
        chosen.map((player) => {
          const gate = {
            arrived: Promise.withResolvers<void>(),
            opened: Promise.withResolvers<void>(),
          };
          held.set(player, gate);
          return gate.arrived.promise;
        }),
      );
    },
    stop: async () => {
      leaving.abort();
      release();
      await Promise.all(lives);
    },
  };
}

/** Where a player waits who is held back. */
interface Gate {
  readonly arrived: PromiseWithResolvers<void>;
  readonly opened: PromiseWithResolvers<void>;
}
