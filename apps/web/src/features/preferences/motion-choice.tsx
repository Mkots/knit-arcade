import type { ReactElement } from "react";

import { settingsTexts } from "../../texts/settings.ts";
import { useTexts } from "../language/texts.ts";
import { Choice } from "./choice.tsx";
import { changePreferences, usePreferences } from "./preferences.ts";

/** A visitor can only ask for less motion than the device, never for more. */
export function MotionChoice(): ReactElement {
  const texts = useTexts(settingsTexts);
  return (
    <Choice
      name="motion"
      title={texts.motion}
      value={usePreferences().motion}
      options={[
        { value: "system", text: texts.motionSystem },
        { value: "reduced", text: texts.motionReduced },
      ]}
      onChange={(motion) => changePreferences({ motion })}
    />
  );
}
