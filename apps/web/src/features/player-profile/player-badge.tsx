import type { Cosmetic } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { Portrait } from "./portrait.tsx";

interface PlayerBadgeProps {
  readonly nickname: string;
  readonly avatar: Cosmetic | null;
  readonly frame: Cosmetic | null;
}

/** A player wherever others see them, such as in a ranking. It leads to the profile. */
export function PlayerBadge({ nickname, avatar, frame }: PlayerBadgeProps): ReactElement {
  return (
    <Link
      to="/players/$nickname"
      params={{ nickname }}
      className="inline-flex min-h-11 max-w-full items-center gap-3 font-bold underline"
    >
      <Portrait avatar={avatar} frame={frame} size="size-11" isDecoration />
      <span className="min-w-0 wrap-anywhere">{nickname}</span>
    </Link>
  );
}
