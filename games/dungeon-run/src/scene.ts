import type { Direction, Position, View } from "@knit-arcade/dungeon-run-server/messages";
import { Application, Container, Sprite } from "pixi.js";
// PixiJS otherwise builds functions from text, which a strict policy of a page forbids.
// oxlint-disable-next-line import/no-unassigned-import -- replaces parts of PixiJS
import "pixi.js/unsafe-eval";

import { type Motion, placeAt, planMotions } from "./animation.ts";
import type { HeroColour } from "./journal.ts";
import type { Pose, Theme } from "./pictures.ts";
import { type FigureName, loadSprites, type PictureName, type Sprites } from "./sprites.ts";

const SIZE = 7;
/** An animation never delays the next command: a new state ends it. */
const MOTION_MS = 180;

interface Look {
  readonly colour: HeroColour;
  readonly theme: Theme;
  readonly isMoving: boolean;
}

export interface Scene {
  /** Shows a state at once, and then how it came about. */
  readonly show: (view: View, look: Look) => void;
  /** The hero runs against something. */
  readonly bump: (direction: Direction) => void;
}

interface Figure {
  readonly container: Container;
  readonly sprite: Sprite;
  readonly at: Position;
  readonly motion: Motion;
  readonly name: FigureName;
  /** Without a motion. */
  readonly pose: Pose;
}

/** Draws the floor into this element, and only when something changed. Fails if the browser has nothing to draw with. */
export async function createScene(frame: HTMLElement): Promise<Scene> {
  const app = new Application();
  await app.init({
    width: frame.clientWidth,
    height: frame.clientWidth,
    antialias: true,
    autoDensity: true,
    autoStart: false,
    backgroundAlpha: 0,
    resolution: Math.max(1, window.devicePixelRatio),
  });
  const sprites = await loadSprites();
  // One unit is one cell, whatever its size on the screen is.
  const world = new Container();
  app.stage.addChild(world);
  frame.replaceChildren(app.canvas);

  let shown: View | undefined;
  let look: Look | undefined;
  let figures: ReadonlyMap<string, Figure> = new Map();
  let request = 0;

  function resize(): void {
    const width = frame.clientWidth;
    if (width === 0) return;
    app.renderer.resize(width, width);
    world.scale.set(width / SIZE);
    app.render();
  }

  function draw(view: View, wanted: Look): void {
    for (const child of world.removeChildren()) child.destroy({ children: true });
    world.addChild(...drawFloor(view, wanted.theme, sprites));
    const motions = shown === undefined ? new Map() : planMotions(shown, view);
    figures = drawFigures(view, wanted.colour, sprites, motions);
    world.addChild(...[...figures.values()].map(({ container }) => container));
  }

  /** Moves the figures to their places, which are the final ones already. */
  function animate(): void {
    cancelAnimationFrame(request);
    const start = performance.now();
    frame.dataset["moving"] = "";
    const step = (now: number): void => {
      const progress = Math.min(1, Math.max(0, now - start) / MOTION_MS);
      for (const figure of figures.values()) placeFigure(figure, progress, sprites);
      app.render();
      if (progress < 1) request = requestAnimationFrame(step);
      else delete frame.dataset["moving"];
    };
    step(start);
  }

  function rest(): void {
    cancelAnimationFrame(request);
    delete frame.dataset["moving"];
    for (const figure of figures.values()) placeFigure(figure, 1, sprites);
    app.render();
  }

  new ResizeObserver(resize).observe(frame);
  resize();

  return {
    show: (view, wanted) => {
      const isNewTurn = shown !== undefined && view.turn !== shown.turn;
      const isSame = shown !== undefined && !isNewTurn && view.outcome === shown.outcome;
      if (isSame && isSameLook(look, wanted)) return;
      draw(view, wanted);
      shown = view;
      look = wanted;
      if (isNewTurn && wanted.isMoving) animate();
      else rest();
    },
    bump: (direction) => {
      const hero = figures.get("hero");
      if (hero === undefined || look?.isMoving !== true) return;
      figures = new Map([...figures, ["hero", { ...hero, motion: { towards: direction } }]]);
      animate();
    },
  };
}

function isSameLook(one: Look | undefined, other: Look): boolean {
  return one !== undefined && one.colour === other.colour && one.theme === other.theme;
}

function createSprite(sprites: Sprites, name: PictureName, { x, y }: Position, size = 1): Sprite {
  const sprite = new Sprite(sprites.get(name));
  sprite.position.set(x, y);
  sprite.setSize(size);
  return sprite;
}

function drawFloor(view: View, theme: Theme, sprites: Sprites): readonly Sprite[] {
  const ground = Array.from({ length: SIZE * SIZE }, (_, index) => {
    const at = { x: index % SIZE, y: Math.floor(index / SIZE) };
    const name = (at.x + at.y) % 2 === 0 ? "ground" : "other-ground";
    return createSprite(sprites, `${name}-${theme}`, at);
  });
  return [
    ...ground,
    createSprite(sprites, `entrance-${theme}`, view.entrance),
    ...view.walls.map((at) => createSprite(sprites, `wall-${theme}`, at)),
    createSprite(sprites, "stairs", view.stairs),
    createSprite(sprites, view.chestOpen ? "open-chest" : "chest", view.chest),
  ];
}

function drawFigures(
  view: View,
  colour: HeroColour,
  sprites: Sprites,
  motions: ReadonlyMap<string | number, Motion>,
): ReadonlyMap<string, Figure> {
  const figures = new Map<string, Figure>();
  const add = (
    actor: string,
    { signs = [], ...figure }: Omit<Figure, "container" | "sprite"> & { signs?: readonly Sprite[] },
  ): void => {
    const container = new Container();
    const sprite = createSprite(sprites, `${figure.name}-standing`, { x: 0.03, y: 0.03 }, 0.94);
    container.addChild(sprite, ...signs);
    figures.set(actor, { ...figure, container, sprite });
  };
  for (const { number, kind, at, health, actsNext } of view.monsters) {
    const sign = createSprite(sprites, actsNext ? "acts" : "rests", { x: 0.68, y: 0.02 }, 0.32);
    const hearts = [0, 1].map((index) =>
      createSprite(
        sprites,
        index < health ? "heart" : "lost-heart",
        { x: 0.24 + index * 0.27, y: 0.72 },
        0.27,
      ),
    );
    const signs = kind === "beetle" ? [sign, ...hearts] : [sign];
    const motion = motions.get(number) ?? {};
    add(String(number), { name: kind, pose: "standing", at, motion, signs });
  }
  add("hero", {
    name: `hero-${colour}`,
    pose: view.health === 0 ? "hurt" : "standing",
    at: view.hero,
    motion: motions.get("hero") ?? {},
  });
  return figures;
}

function placeFigure(figure: Figure, progress: number, sprites: Sprites): void {
  const { container, sprite, name, at, motion } = figure;
  const { x, y } = placeAt(motion, at, progress);
  container.position.set(x, y);
  const pose = progress < 1 && motion.pose !== undefined ? motion.pose : figure.pose;
  sprite.texture = sprites.get(`${name}-${pose}`) ?? sprite.texture;
}
