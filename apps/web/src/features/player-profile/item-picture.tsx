import type { Cosmetic } from "@knit-arcade/contracts";
import { ProfileSymbol } from "@knit-arcade/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { publicProfileTexts } from "../../texts/player-profile.ts";
import { useTexts } from "../language/texts.ts";

interface ItemPictureProps {
  /** Null if nobody knows at the moment which item it is. */
  readonly picture: Cosmetic["picture"] | null;
  /** Gives the size, so that nothing moves whatever happens to the picture. */
  readonly className: string;
  /** Text next to it says the same, or it only repeats what is there already. */
  readonly isDecoration?: boolean;
  /** Stands above other pictures, so a neutral one would hide them. */
  readonly isOverlay?: boolean;
}

/** The picture of an item, or a neutral one of the same size if it cannot be loaded. */
export function ItemPicture(props: ItemPictureProps): ReactElement {
  // Another picture gets another chance.
  return <LoadedPicture key={props.picture?.url} {...props} />;
}

function LoadedPicture({
  picture,
  className,
  isDecoration = false,
  isOverlay = false,
}: ItemPictureProps): ReactElement {
  const { noPicture } = useTexts(publicProfileTexts);
  const [isMissing, setIsMissing] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // It may have failed before the page began to listen.
    if (image.current?.complete === true && image.current.naturalWidth === 0) setIsMissing(true);
  }, []);
  if (picture === null || isMissing) {
    const label = picture === null ? noPicture : `${picture.alt}. ${noPicture}`;
    return (
      <span
        {...(isDecoration ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
        className={`text-bark grid place-items-center ${isOverlay ? "border-seam rounded-patch border-4" : "bg-season-soft"} ${className}`}
      >
        {!isOverlay && <ProfileSymbol />}
      </span>
    );
  }
  return (
    <img
      ref={image}
      src={picture.url}
      width={picture.width}
      height={picture.height}
      alt={isDecoration ? "" : picture.alt}
      onError={() => setIsMissing(true)}
      className={`object-cover ${className}`}
    />
  );
}
