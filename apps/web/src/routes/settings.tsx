import { YarnLine } from "@knit-arcade/ui";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { Contact } from "../features/app-shell/contact.tsx";
import { describePage } from "../features/app-shell/page-title.ts";
import { LanguageChoice } from "../features/language/language-choice.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { MotionChoice } from "../features/preferences/motion-choice.tsx";
import { SoundChoice } from "../features/preferences/sound-choice.tsx";
import { ThemeChoice } from "../features/preferences/theme-choice.tsx";
import { settingsTexts } from "../texts/settings.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/settings")({
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).settings),
  component: SettingsPage,
});

function SettingsPage(): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(settingsTexts);
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{names.settings}</h1>
      <p className="text-bark max-w-[70ch]">{texts.deviceNote}</p>
      <ThemeChoice />
      <YarnLine />
      <SoundChoice />
      <YarnLine />
      <MotionChoice />
      <LanguageChoice />
      <Contact />
    </div>
  );
}
