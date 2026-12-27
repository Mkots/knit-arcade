import { BUTTON_LOOK, Mascot } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { lobbyTexts } from "../../texts/lobby.ts";
import { useTexts } from "../language/texts.ts";

/** What the lobby announces if there is nothing else. It is a part of the application, so it needs nobody. */
// [impl:lobby-content/fr-004#1]
export function BuiltInBanner(): ReactElement {
  const texts = useTexts(lobbyTexts);
  return (
    <div className="stitched rounded-patch bg-linen shadow-patch flex flex-wrap items-center gap-4 p-6">
      <Mascot mood="happy" />
      <div className="flex min-w-0 flex-1 basis-48 flex-col items-start gap-3">
        <h2 className="text-2xl font-bold">{texts.welcome}</h2>
        <p className="max-w-[70ch]">{texts.introduction}</p>
        <Link to="/games" className={BUTTON_LOOK}>
          {texts.toGames}
        </Link>
      </div>
    </div>
  );
}
