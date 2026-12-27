import type { GameSession, GameSessionState } from "@knit-arcade/game-host";
import { type RefObject, useEffect } from "react";

import { useEffectivePreferences } from "../preferences/preferences.ts";

/** Tells the game how the visitor wants it to look and sound: after each handshake, which is a new state, and after each change. */
// [impl:game-integration/fr-017#1]
export function useGamePreferences(
  session: RefObject<GameSession | null>,
  state: GameSessionState,
): void {
  const { locale, theme, sound, reducedMotion } = useEffectivePreferences();
  useEffect(() => {
    if (state.status !== "connected") return;
    session.current?.send("preferences.changed", { locale, theme, sound, reducedMotion });
  }, [session, state, locale, theme, sound, reducedMotion]);
}
