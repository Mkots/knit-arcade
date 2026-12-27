import type { ReactElement } from "react";

import { editorialTexts } from "../../texts/editorial.ts";
import { Instant } from "../language/instant.tsx";
import { useTexts } from "../language/texts.ts";

/** Says that what follows is a draft, so that nobody takes it for the page itself. */
export function PreviewBar({ expiresAt }: { readonly expiresAt: string }): ReactElement {
  const texts = useTexts(editorialTexts);
  return (
    <p className="rounded-mark border-seam bg-linen mb-6 border-2 border-dashed p-4">
      <strong>{texts.preview}</strong>
      {". "}
      {texts.previewEnds} <Instant value={expiresAt} />
    </p>
  );
}
