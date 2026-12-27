import type { ComponentProps, ReactElement } from "react";

/** Also for a link that is the main way on. */
export const BUTTON_LOOK =
  "rounded-patch bg-berry text-wool shadow-patch hover:bg-berry-deep disabled:bg-bark aria-disabled:bg-bark min-h-11 min-w-11 px-6 py-3 font-bold wrap-anywhere disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";

/** A button with a seam. It takes everything that a native button takes. */
// [impl:engineering-foundation/fr-008#1]
export function Button({ className = "", ...props }: ComponentProps<"button">): ReactElement {
  return <button type="button" className={`${BUTTON_LOOK} ${className}`} {...props} />;
}
