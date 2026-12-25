import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { getApiUrl } from "../features/platform-status/get-api-url.ts";
import { PlatformStatus } from "../features/platform-status/platform-status.tsx";

export const Route = createFileRoute("/")({
  loader: () => getApiUrl(),
  component: StartPage,
});

// [impl:engineering-foundation/fr-007#1]
function StartPage(): ReactElement {
  const apiUrl = Route.useLoaderData();
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-8 p-6">
      <section className="stitched rounded-patch bg-linen flex w-full flex-col items-center gap-4 px-8 py-16 text-center shadow-lg">
        <h1 className="text-4xl font-bold sm:text-6xl">Knit Arcade</h1>
        <p className="text-bark max-w-prose text-lg">
          A cozy arcade of small games, knitted by hand. The needles are still moving, and the first
          games are not finished yet.
        </p>
        <PlatformStatus apiUrl={apiUrl} />
      </section>
    </main>
  );
}
