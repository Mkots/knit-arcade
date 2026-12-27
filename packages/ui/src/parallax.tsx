import type { ReactElement, ReactNode } from "react";

/**
 * A layer that moves by up to 12 pixels against the page while the visitor scrolls. It has no text and no controls, but may be a
 * picture with an alternative text.
 */
// [impl:app-shell/fr-016#1]
export function Parallax({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="parallax">{children}</div>;
}
