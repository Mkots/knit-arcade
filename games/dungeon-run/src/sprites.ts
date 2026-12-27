import { Texture } from "pixi.js";

import { toAddress } from "./elements.ts";
import type { HeroColour } from "./journal.ts";
import {
  drawBeetle,
  drawChest,
  drawEntrance,
  drawGround,
  drawHeart,
  drawHero,
  drawMoth,
  drawSign,
  drawStairs,
  drawWall,
  type Pose,
  type Theme,
} from "./pictures.ts";

const HERO_COLOURS: readonly HeroColour[] = ["berry", "moss", "honey", "sky"];
const POSES: readonly Pose[] = ["standing", "attacking", "hurt"];
const THEMES: readonly Theme[] = ["light", "dark"];

export type FigureName = `hero-${HeroColour}` | "moth" | "beetle";

/** The name of a picture for the scene. Nobody has drawn a hurt monster, because it is gone or fights on. */
export type PictureName =
  | `${FigureName}-${Pose}`
  | `${"ground" | "other-ground" | "wall" | "entrance"}-${Theme}`
  | "stairs"
  | "chest"
  | "open-chest"
  | "acts"
  | "rests"
  | "heart"
  | "lost-heart";

export type Sprites = ReadonlyMap<PictureName, Texture>;

/** Turns every picture into one for the scene. All of them are part of the game, so nothing is requested. */
export async function loadSprites(): Promise<Sprites> {
  return new Map(
    await Promise.all(
      listPictures().map(async ([name, svg]): Promise<[PictureName, Texture]> => {
        const image = new Image();
        image.src = toAddress(svg);
        await image.decode();
        const texture = Texture.from(image);
        // They are shown much smaller than they are.
        texture.source.autoGenerateMipmaps = true;
        texture.source.scaleMode = "linear";
        return [name, texture];
      }),
    ),
  );
}

function listPictures(): readonly (readonly [PictureName, string])[] {
  return [
    ...HERO_COLOURS.flatMap((colour) =>
      POSES.map((pose) => [`hero-${colour}-${pose}`, drawHero(colour, pose)] as const),
    ),
    ...THEMES.flatMap(
      (theme) =>
        [
          [`ground-${theme}`, drawGround(theme, false)],
          [`other-ground-${theme}`, drawGround(theme, true)],
          [`wall-${theme}`, drawWall(theme)],
          [`entrance-${theme}`, drawEntrance(theme)],
        ] as const,
    ),
    ["moth-standing", drawMoth()],
    ["moth-attacking", drawMoth("attacking")],
    ["beetle-standing", drawBeetle()],
    ["beetle-attacking", drawBeetle("attacking")],
    ["stairs", drawStairs()],
    ["chest", drawChest(false)],
    ["open-chest", drawChest(true)],
    ["acts", drawSign(true)],
    ["rests", drawSign(false)],
    ["heart", drawHeart(true)],
    ["lost-heart", drawHeart(false)],
  ];
}
