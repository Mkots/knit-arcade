import { useRouter } from "@tanstack/react-router";
import { type ReactElement, useEffect, useState } from "react";

/**
 * Does what a browser does when it loads a page: the focus goes to the start of the content, and the title is announced. A change
 * of the filter in the address is not a new page. The router restores the position.
 */
// [impl:app-shell/fr-008#1]
export function PageChange(): ReactElement {
  const router = useRouter();
  const [title, setTitle] = useState("");

  useEffect(
    () =>
      router.subscribe("onRendered", ({ fromLocation, toLocation }) => {
        if (fromLocation === undefined || fromLocation.pathname === toLocation.pathname) return;
        const heading = document.querySelector<HTMLElement>("main h1");
        if (heading !== null) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
        setTitle(document.title);
      }),
    [router],
  );

  return (
    <div aria-live="polite" className="sr-only">
      {title}
    </div>
  );
}
