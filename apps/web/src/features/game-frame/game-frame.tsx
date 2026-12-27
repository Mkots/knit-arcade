import { type GameSession, type GameSessionState, openGame } from "@knit-arcade/game-host";
import type { GameManifest } from "@knit-arcade/game-protocol";
import { Button } from "@knit-arcade/ui";
import { useBlocker } from "@tanstack/react-router";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { playTexts } from "../../texts/play.ts";
import { useTexts } from "../language/texts.ts";
import { useGamePreferences } from "../play/preferences.ts";

interface GameFrameProps {
  readonly manifest: GameManifest;
  readonly trustedOrigins: readonly string[];
}

/** Shows a game, its state, and the button that closes it. */
export function GameFrame({ manifest, trustedOrigins }: GameFrameProps): ReactElement {
  const texts = useTexts(playTexts);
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

  useGamePreferences(session, state);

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
      <output className="font-bold">
        {texts[state.status === "failed" ? state.reason : state.status]}
      </output>
      <div
        ref={container}
        className="rounded-patch bg-linen aspect-video w-full overflow-hidden shadow-patch *:size-full"
      />
      <Button disabled={!isOpen} onClick={() => void session.current?.close()}>
        {texts.close}
      </Button>
    </>
  );
}
