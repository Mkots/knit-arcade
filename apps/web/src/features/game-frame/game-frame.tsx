import {
  type GameFailure,
  type GameSession,
  type GameSessionState,
  openGame,
} from "@knit-arcade/game-host";
import type { GameManifest } from "@knit-arcade/game-protocol";
import { Button } from "@knit-arcade/ui";
import { useBlocker } from "@tanstack/react-router";
import { type ReactElement, useEffect, useRef, useState } from "react";

const FAILURES: Record<GameFailure, string> = {
  untrusted_origin: "This game comes from a place that the arcade does not trust",
  platform_origin: "This game must not share the address of the arcade",
  timeout: "The game did not answer in time",
  unsupported_version: "The game does not fit this version of the arcade",
};

interface GameFrameProps {
  readonly manifest: GameManifest;
  readonly trustedOrigins: readonly string[];
}

/** Shows a game, its state, and the button that closes it. */
export function GameFrame({ manifest, trustedOrigins }: GameFrameProps): ReactElement {
  const container = useRef<HTMLDivElement>(null);
  const session = useRef<GameSession>(null);
  const [state, setState] = useState<GameSessionState>({ status: "loading" });

  useEffect(() => {
    if (container.current === null) return;
    const opened = openGame({
      manifest,
      trustedOrigins,
      container: container.current,
      onStateChange: setState,
    });
    session.current = opened;
    return () => void opened.close();
  }, [manifest, trustedOrigins]);

  // Leaving the page removes the frame, so the game hears about the end before.
  useBlocker({
    shouldBlockFn: async () => {
      await session.current?.close();
      return false;
    },
    enableBeforeUnload: false,
  });

  const isOpen = state.status === "loading" || state.status === "connected";
  return (
    <>
      <output className="font-bold">{describe(state)}</output>
      <div
        ref={container}
        className="rounded-patch bg-linen aspect-video w-full overflow-hidden shadow-lg *:size-full"
      />
      <Button disabled={!isOpen} onClick={() => void session.current?.close()}>
        Close the game
      </Button>
    </>
  );
}

function describe(state: GameSessionState): string {
  switch (state.status) {
    case "loading":
      return "Connecting…";
    case "connected":
      return "Connected";
    case "closed":
      return "The game is closed";
    case "failed":
      return FAILURES[state.reason];
  }
}
