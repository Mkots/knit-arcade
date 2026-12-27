import type { ReactElement } from "react";

import { settingsTexts } from "../../texts/settings.ts";
import { useTexts } from "../language/texts.ts";
import { Choice } from "./choice.tsx";
import { changePreferences, usePreferences } from "./preferences.ts";

// [impl:app-shell/fr-002#1]
export function ThemeChoice(): ReactElement {
  const texts = useTexts(settingsTexts);
  return (
    <Choice
      name="theme"
      title={texts.theme}
      value={usePreferences().theme}
      options={[
        { value: "system", text: texts.themeSystem },
        { value: "light", text: texts.themeLight },
        { value: "dark", text: texts.themeDark },
      ]}
      onChange={(theme) => changePreferences({ theme })}
    />
  );
}
