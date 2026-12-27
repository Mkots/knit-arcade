import type { Promotion } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { PlatformLink } from "./platform-link.tsx";

/** Smaller announcements below the games. */
// [impl:lobby-content/fr-008#1]
export function Promotions({
  promotions,
}: {
  readonly promotions: readonly Promotion[];
}): ReactElement {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {promotions.map(({ id, title, text, picture, target }) => (
        <li
          key={id}
          className="group rounded-patch bg-linen shadow-patch relative flex flex-col overflow-hidden"
        >
          <div className="bg-season-soft relative aspect-3/2 overflow-hidden">
            <img
              src={picture.url}
              width={picture.width}
              height={picture.height}
              alt={picture.alt ?? ""}
              loading="lazy"
              className="cover-drift"
            />
          </div>
          <div className="flex flex-col gap-2 p-4">
            <h3 className="text-lg font-bold">
              {/* The whole tile belongs to this link. */}
              <PlatformLink
                path={target.path}
                className="inline-flex min-h-11 items-center underline after:absolute after:inset-0"
              >
                {title}
              </PlatformLink>
            </h3>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
