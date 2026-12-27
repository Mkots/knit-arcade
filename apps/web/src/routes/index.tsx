import { Mascot } from "@knit-arcade/ui";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useTexts } from "../features/language/texts.ts";
import { getApiUrl } from "../features/platform-status/get-api-url.ts";
import { PlatformStatus } from "../features/platform-status/platform-status.tsx";
import { pageTexts, shellTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/")({
  loader: () => getApiUrl(),
  component: StartPage,
});

// [impl:engineering-foundation/fr-007#1]
function StartPage(): ReactElement {
  const { brand } = useTexts(shellTexts);
  const texts = useTexts(pageTexts);
  const apiUrl = Route.useLoaderData();
  return (
    <section className="stitched rounded-patch bg-linen shadow-patch mx-auto flex max-w-3xl flex-col items-center gap-4 p-6 text-center">
      <Mascot mood="happy" />
      <h1 className="text-3xl font-bold">{brand}</h1>
      <p className="text-bark max-w-[70ch] text-lg">{texts.startIntroduction}</p>
      <PlatformStatus apiUrl={apiUrl} />
    </section>
  );
}
