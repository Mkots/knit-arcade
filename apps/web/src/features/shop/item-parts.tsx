import type { ItemRarity, PublicItem } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect, useRef } from "react";

import { rarityTexts, shopTexts } from "../../texts/shop.ts";
import { useTexts } from "../language/texts.ts";

export const LINK = "inline-flex min-h-11 items-center underline";

/** The same place for every type, so that the cards of a row have the same height. */
export function ItemPicture({ picture }: Pick<PublicItem, "picture">): ReactElement {
  const { url, width, height, alt } = picture;
  return (
    <div className="bg-season-soft relative aspect-3/2">
      <img
        src={url}
        width={width}
        height={height}
        alt={alt ?? ""}
        loading="lazy"
        className="absolute inset-0 size-full object-contain"
      />
    </div>
  );
}

/** More signs for more rarity, for everybody who does not see colors. */
const RARITY_SIGNS = { common: "◆", rare: "◆◆", epic: "◆◆◆" } as const;

export function Rarity({ rarity }: { readonly rarity: ItemRarity }): ReactElement {
  return (
    <>
      {useTexts(rarityTexts)[rarity]}{" "}
      <span aria-hidden="true" className="text-honey">
        {RARITY_SIGNS[rarity]}
      </span>
    </>
  );
}

/** The way from an owned item to the choice of the appearance. */
export function LookLink({
  item,
  takesFocus = false,
}: {
  readonly item: Pick<PublicItem, "name">;
  /** The item has just been bought, and the button that had the focus is gone. */
  readonly takesFocus?: boolean;
}): ReactElement {
  const texts = useTexts(shopTexts);
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (takesFocus) link.current?.focus();
  }, [takesFocus]);
  return (
    <Link ref={link} to="/profile" aria-label={texts.chooseWith(item.name)} className={LINK}>
      {texts.choose}
    </Link>
  );
}
