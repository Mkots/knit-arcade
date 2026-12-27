import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { describePage } from "../features/app-shell/page-title.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { Article } from "../features/editorial-pages/article.tsx";
import { PreviewBar } from "../features/editorial-pages/preview-bar.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { Lobby } from "../features/lobby/lobby.tsx";
import { getApiUrl } from "../features/platform-status/get-api-url.ts";
import { getPreview } from "../features/public-content/get-content.ts";
import { describeFreshness, keepPrivate } from "../public-page.ts";
import { editorialTexts } from "../texts/editorial.ts";
import { headTexts } from "../texts/heads.ts";

/** One draft in its place. It is never listed, because it is not in the table of listed pages. */
export const Route = createFileRoute("/preview/$token")({
  loader: async ({ context: { language }, params: { token } }) => {
    const [apiUrl, answer] = await Promise.all([
      getApiUrl(),
      getPreview({ data: { token, language } }),
    ]);
    keepPrivate();
    if (answer.status === "missing") throw notFound();
    if (answer.status === "unavailable") describeFreshness(answer.status);
    return { apiUrl, answer };
  },
  gcTime: 0,
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(headTexts, context.language).preview),
  component: Page,
});

function Page(): ReactElement {
  const { apiUrl, answer } = Route.useLoaderData();
  const { preview: title } = useTexts(headTexts);
  const { unavailable } = useTexts(editorialTexts);
  if (answer.status === "unavailable") {
    return <Unavailable title={title} text={unavailable} />;
  }
  const { preview, lobby } = answer;
  return (
    <>
      <PreviewBar expiresAt={preview.expiresAt} />
      {preview.kind === "page" ? (
        <Article page={preview.content} isOutdated={false} />
      ) : (
        lobby !== undefined && <Lobby apiUrl={apiUrl} lobby={lobby} />
      )}
    </>
  );
}
