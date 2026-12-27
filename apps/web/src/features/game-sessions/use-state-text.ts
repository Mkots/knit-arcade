import type { GameSession } from "@knit-arcade/contracts";

import { sessionStateTexts } from "../../texts/game-sessions.ts";
import { useTexts } from "../language/texts.ts";

/** The state of a session. For a settled one, its outcome says more. */
export function useStateText({ state, result }: Pick<GameSession, "state" | "result">): string {
  const texts = useTexts(sessionStateTexts);
  if (state !== "settled") return texts[state];
  // The contract gives every settled session a result.
  return texts[result?.outcome ?? "completed"];
}
