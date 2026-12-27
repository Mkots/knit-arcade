import type { Cosmetic, PublicProfile } from "@knit-arcade/contracts";
import type { ReactElement, ReactNode } from "react";

import { ItemPicture } from "./item-picture.tsx";

interface PortraitProps {
  readonly avatar: Cosmetic | null;
  readonly frame: Cosmetic | null;
  /** The width and the height. */
  readonly size: string;
  readonly isDecoration?: boolean;
}

/** The avatar in its frame. */
export function Portrait({ avatar, frame, size, isDecoration }: PortraitProps): ReactElement {
  const settings = isDecoration === undefined ? {} : { isDecoration };
  return (
    <span className={`relative block shrink-0 ${size}`}>
      <ItemPicture
        picture={avatar?.picture ?? null}
        className="absolute inset-[9%] size-[82%] rounded-[18%]"
        {...settings}
      />
      <ItemPicture
        picture={frame?.picture ?? null}
        className="absolute inset-0 size-full"
        isOverlay
        {...settings}
      />
    </span>
  );
}

interface LookProps {
  readonly appearance: PublicProfile["appearance"];
  /** The name of the player, and what belongs to it. */
  readonly children: ReactNode;
}

/** A whole appearance. The profile and the preview of the editor show the same. */
export function Look({ appearance, children }: LookProps): ReactElement {
  const { avatar, frame, background } = appearance;
  return (
    <div className="rounded-patch bg-linen shadow-patch overflow-hidden">
      <ItemPicture picture={background?.picture ?? null} className="block aspect-3/1 w-full" />
      <div className="flex flex-wrap items-end gap-4 px-4 pb-6 sm:px-6">
        <div className="relative -mt-12 sm:-mt-16">
          <Portrait avatar={avatar} frame={frame} size="size-32 sm:size-40" />
        </div>
        <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1 pt-4 wrap-anywhere">
          {children}
        </div>
      </div>
    </div>
  );
}
