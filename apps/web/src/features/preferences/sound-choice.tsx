import { useHydrated } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { settingsTexts } from "../../texts/settings.ts";
import { useTexts } from "../language/texts.ts";
import { changePreferences, usePreferences } from "./preferences.ts";

/** The arcade itself is silent. The choice is for the games. */
export function SoundChoice(): ReactElement {
  const texts = useTexts(settingsTexts);
  const isStarted = useHydrated();
  const { sound } = usePreferences();
  return (
    <fieldset disabled={!isStarted}>
      <legend className="text-xl font-bold">{texts.sound}</legend>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="accent-berry size-5"
          checked={isStarted && sound}
          onChange={({ target }) => changePreferences({ sound: target.checked })}
        />
        {texts.soundOn}
      </label>
    </fieldset>
  );
}
