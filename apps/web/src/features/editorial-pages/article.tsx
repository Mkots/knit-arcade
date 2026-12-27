import type { EditorialPage } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { editorialTexts } from "../../texts/editorial.ts";
import { useTexts } from "../language/texts.ts";
import { PageText } from "./page-text.tsx";

interface ArticleProps {
  readonly page: EditorialPage;
  /** The page is a copy, because the backend does not answer. */
  readonly isOutdated: boolean;
}

export function Article({ page: { title, blocks }, isOutdated }: ArticleProps): ReactElement {
  const { outdated } = useTexts(editorialTexts);
  return (
    <article className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      {isOutdated && <p className="rounded-mark border-seam border p-4">{outdated}</p>}
      <PageText blocks={blocks} />
    </article>
  );
}
