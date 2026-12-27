import { FIELD, type MeteorView, SHIP } from "@knit-arcade/meteor-rush-server/messages";
import * as Phaser from "phaser";

import { createEffects, type Effects, SHAKE } from "./effects.ts";
import { colorOf, paintShape, SHAPES, type Theme } from "./textures.ts";

/** What the field shows. */
interface FieldPicture {
  readonly view: MeteorView | undefined;
  readonly viewBefore: MeteorView | undefined;
  readonly viewAt: number;
  readonly theme: Theme;
  readonly isMotionReduced: boolean;
}

/** The time between two states. The picture is this much behind the rules, so that everything moves evenly. */
const STEP_MS = 50;
const THEMES: readonly Theme[] = ["light", "dark"];
const SHAPE_NAMES = ["sky", "ship", "shield", "meteor", "star", "spark"] as const;

/** Draws the field into this element, for as long as the page lives. Resolves when the first picture is there. */
export function createField(
  parent: HTMLElement,
  read: () => FieldPicture,
  now: () => number,
): Promise<void> {
  const drawn = Promise.withResolvers<void>();
  // As many pixels as the element has, up to twice its units. Three times as many look hardly better on a phone, and one without a
  // fast graphics chip then shows less than half of the frames.
  const pixels = (parent.clientHeight * window.devicePixelRatio) / FIELD.height;
  const scale = Math.min(2, Math.max(1, Math.ceil(pixels)));
  const scene = new FieldScene(scale, read, now, drawn.resolve);
  const game = new Phaser.Game({
    parent,
    scene,
    banner: false,
    autoFocus: false,
    transparent: true,
    width: FIELD.width * scale,
    height: FIELD.height * scale,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  });
  game.canvas.setAttribute("aria-hidden", "true");
  return drawn.promise;
}

class FieldScene extends Phaser.Scene {
  readonly #scale: number;
  readonly #read: () => FieldPicture;
  readonly #now: () => number;
  readonly #ready: () => void;
  readonly #meteors = new Map<number, Phaser.GameObjects.Image>();
  readonly #stars = new Map<number, Phaser.GameObjects.Image>();
  #parts: Parts | undefined;
  /** What was drawn last, to notice hits and collected stars. */
  #shown: FieldPicture | undefined;

  constructor(scale: number, read: () => FieldPicture, now: () => number, ready: () => void) {
    super("field");
    this.#scale = scale;
    this.#read = read;
    this.#now = now;
    this.#ready = ready;
  }

  create(): void {
    this.#paintTextures();
    this.cameras.main.setZoom(this.#scale).centerOn(FIELD.width / 2, FIELD.height / 2);
    const middle = [FIELD.width / 2, FIELD.height / 2] as const;
    const sky = this.add
      .tileSprite(...middle, FIELD.width + 2 * SHAKE, FIELD.height + 2 * SHAKE, "sky-dark")
      .setTileScale(1 / this.#scale);
    const line = this.add.graphics();
    const shield = this.#addImage("shield", SHIP.startX, SHIP.y).setDepth(2);
    const ship = this.#addImage("ship", SHIP.startX, SHIP.y).setDepth(2);
    this.#parts = { sky, line, shield, ship, effects: createEffects(this, this.#scale) };
    this.#ready();
  }

  override update(): void {
    const picture = this.#read();
    const parts = this.#parts;
    if (parts === undefined) return;
    if (picture.theme !== this.#shown?.theme) this.#changeTheme(parts, picture.theme);
    if (picture.isMotionReduced !== this.#shown?.isMotionReduced) {
      parts.effects.setReduced(picture.isMotionReduced);
    }
    this.#place(parts, picture);
    this.#celebrate(parts, picture);
    this.#shown = picture;
  }

  #place(parts: Parts, { view, viewBefore = view, viewAt, theme }: FieldPicture): void {
    const now = this.#now();
    const isVisible = view !== undefined;
    parts.ship.setVisible(isVisible);
    parts.shield.setVisible(view?.isProtected === true);
    if (view === undefined || viewBefore === undefined) {
      this.#move(this.#meteors, "meteor", theme, [], [], 1);
      this.#move(this.#stars, "star", theme, [], [], 1);
    } else {
      const part = Math.min(1, Math.max(0, (now - viewAt) / STEP_MS));
      const x = between(viewBefore.ship.x, view.ship.x, part);
      parts.ship.x = x;
      parts.shield.x = x;
      this.#move(this.#meteors, "meteor", theme, view.meteors, viewBefore.meteors, part);
      this.#move(this.#stars, "star", theme, view.stars, viewBefore.stars, part);
    }
    parts.effects.animate(
      {
        sky: parts.sky,
        ship: parts.ship,
        stones: this.#meteors,
        isProtected: view?.isProtected === true,
      },
      now,
    );
  }

  /** Brings the pictures of all objects of a kind to their places, and removes those that are gone. */
  #move(
    images: Map<number, Phaser.GameObjects.Image>,
    name: "meteor" | "star",
    theme: Theme,
    objects: MeteorView["meteors"],
    before: MeteorView["meteors"],
    part: number,
  ): void {
    const ids = new Set(objects.map(({ id }) => id));
    for (const [id, image] of images) {
      if (ids.has(id)) continue;
      image.destroy();
      images.delete(id);
    }
    for (const { id, x, y } of objects) {
      const image = images.get(id) ?? this.#addImage(name, x, y).setTexture(`${name}-${theme}`);
      images.set(id, image);
      image.y = between(before.find((object) => object.id === id)?.y ?? y, y, part);
    }
  }

  #celebrate({ effects }: Parts, { view, theme }: FieldPicture): void {
    const before = this.#shown?.view;
    // A later step of the same run.
    if (view === undefined || before === undefined || view.step < before.step) return;
    if (view.hits > before.hits) effects.hit(view.ship.x, theme);
    if (view.collected > before.collected) effects.collect(view.ship.x, theme);
  }

  #changeTheme({ sky, line, shield, ship }: Parts, theme: Theme): void {
    sky.setTexture(`sky-${theme}`);
    shield.setTexture(`shield-${theme}`);
    ship.setTexture(`ship-${theme}`);
    for (const image of this.#meteors.values()) image.setTexture(`meteor-${theme}`);
    for (const image of this.#stars.values()) image.setTexture(`star-${theme}`);
    // The seam on which the ship slides.
    line.clear().lineStyle(2, colorOf(theme, "seam"), 0.8);
    for (let x = 4; x < FIELD.width; x += 12) line.lineBetween(x, SHIP.y + 28, x + 6, SHIP.y + 28);
  }

  #addImage(name: "ship" | "shield" | "meteor" | "star", x: number, y: number) {
    return this.add
      .image(x, y, `${name}-dark`)
      .setScale(1 / this.#scale)
      .setDepth(1);
  }

  #paintTextures(): void {
    for (const theme of THEMES) {
      for (const name of SHAPE_NAMES) {
        const { width, height } = SHAPES[name];
        const texture = this.textures.createCanvas(
          `${name}-${theme}`,
          width * this.#scale,
          height * this.#scale,
        );
        if (texture === null) continue;
        paintShape(texture.getContext(), name, theme, this.#scale);
        texture.refresh();
      }
    }
  }
}

interface Parts {
  readonly sky: Phaser.GameObjects.TileSprite;
  readonly line: Phaser.GameObjects.Graphics;
  readonly shield: Phaser.GameObjects.Image;
  readonly ship: Phaser.GameObjects.Image;
  readonly effects: Effects;
}

function between(before: number, after: number, part: number): number {
  return before + (after - before) * part;
}
