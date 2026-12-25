import type { ComponentProps, ReactElement } from "react";

/** A button with a seam. It takes everything that a native button takes. */
// [impl:engineering-foundation/fr-008#1]
export function Button({ className = "", ...props }: ComponentProps<"button">): ReactElement {
  return (
    <button
      type="button"
      className={`rounded-patch bg-berry px-8 py-4 font-bold text-white shadow-md transition-colors hover:bg-berry-deep focus-visible:ring-4 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-wool disabled:cursor-not-allowed disabled:bg-bark ${className}`}
      {...props}
    />
  );
}
