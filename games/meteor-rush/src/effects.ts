import { FIELD, SHIP } from "@knit-arcade/meteor-rush-server/messages";
import type * as Phaser from "phaser";

import { colorOf, type Theme } from "./textures.ts";

export interface Effects {
  /** Moves what only decorates. */
  readonly animate: (picture: Decorations, now: number) => void;
  readonly hit: (x: number, theme: Theme) => void;
  readonly collect: (x: number, theme: Theme) => void;
  readonly setReduced: (isReduced: boolean) => void;
}

interface Decorations {
  readonly sky: Phaser.GameObjects.TileSprite;
  readonly ship: Phaser.GameObjects.Image;
  readonly isProtected: boolean;
  /** The meteors by their number. */
  readonly stones: ReadonlyMap<number, Phaser.GameObjects.Image>;
}

const SKY_SPEED = 0.02;
const TURN_SPEED = 0.0006;
/** At most so many units to each side. */
export const SHAKE = 4;
/** A protected ship blinks twice in a second. */
const BLINK_MS = 250;

/** Whether a protected ship is pale at this time. */
export function isFadedAt(now: number): boolean {
  return Math.floor(now / BLINK_MS) % 2 === 1;
}

/** Shaking, sparks, the moving sky and blinking. With reduced motion there is none of it, and the seam around the ship is enough. */
// [impl:meteor-rush/fr-016#1]
export function createEffects(scene: Phaser.Scene, scale: number): Effects {
  let isReduced = false;
  const sparks = scene.add.particles(0, 0, "spark-dark", {
    emitting: false,
    lifespan: 450,
    speed: { min: 60, max: 180 },
    scale: { start: 1 / scale, end: 0 },
    // Out of the field, and not over a panel for long.
    bounds: new globalThis.DOMRect(0, 0, FIELD.width, FIELD.height),
  });
  const burst = (x: number, count: number, color: number): void => {
    if (isReduced) return;
    sparks.setParticleTint(color);
    sparks.explode(count, x, SHIP.y);
  };
  return {
    animate: ({ sky, ship, isProtected, stones }, now) => {
      sky.tilePositionY = isReduced ? 0 : -now * SKY_SPEED;
      const isFaded = isProtected && !isReduced && isFadedAt(now);
      ship.setAlpha(isFaded ? 0.4 : 1);
      // Each stone lies differently, so that a wave does not look like a pattern.
      for (const [id, stone] of stones) {
        stone.setRotation(id * 1.3 + (isReduced ? 0 : now * TURN_SPEED));
      }
    },
    hit: (x, theme) => {
      burst(x, 14, colorOf(theme, "stone"));
      if (!isReduced) scene.cameras.main.shake(180, SHAKE / FIELD.width / scale);
    },
    collect: (x, theme) => burst(x, 8, colorOf(theme, "star")),
    setReduced: (value) => {
      isReduced = value;
      if (!value) return;
      sparks.killAll();
      scene.cameras.main.shakeEffect.reset();
    },
  };
}
