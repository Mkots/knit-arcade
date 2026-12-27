import type { ReactElement } from "react";

import { useLanguage } from "../language/texts.ts";
import { describeFailure } from "./describe-failure.ts";

/** Says why an action without a form did not work. */
export function ActionFailure({ error }: { readonly error: Error | null }): ReactElement | null {
  const language = useLanguage();
  if (error === null) return null;
  return (
    <p role="alert" className="text-berry-deep font-bold">
      {describeFailure(error, language).form}
    </p>
  );
}
