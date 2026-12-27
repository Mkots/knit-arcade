import { type ReactElement, type SyntheticEvent, useCallback } from "react";

import cheering from "./mascot/cheering.svg?no-inline";
import happy from "./mascot/happy.svg?no-inline";
import sad from "./mascot/sad.svg?no-inline";
import sleeping from "./mascot/sleeping.svg?no-inline";
import thinking from "./mascot/thinking.svg?no-inline";

const PICTURES = { happy, sad, thinking, sleeping, cheering };

export type Mood = keyof typeof PICTURES;

const hide = (picture: HTMLImageElement): void => {
  picture.style.visibility = "hidden";
};

/** Purl, a cat made of a ball of yarn. The text next to it says everything, so nobody has to see it. */
// [impl:app-shell/fr-015#1]
export function Mascot({ mood }: { readonly mood: Mood }): ReactElement {
  // A picture of the server can fail before the application starts.
  const check = useCallback((picture: HTMLImageElement | null) => {
    if (picture?.complete === true && picture.naturalWidth === 0) hide(picture);
  }, []);
  return (
    <img
      key={mood}
      ref={check}
      src={PICTURES[mood]}
      alt=""
      width={96}
      height={96}
      className="size-24 shrink-0"
      onError={({ currentTarget }: SyntheticEvent<HTMLImageElement>) => hide(currentTarget)}
    />
  );
}
