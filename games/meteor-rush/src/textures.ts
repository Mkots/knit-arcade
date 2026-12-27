import { FIELD, METEOR_RADIUS, STAR_RADIUS } from "@knit-arcade/meteor-rush-server/messages";

export type Theme = "light" | "dark";
type ShapeName = "sky" | "ship" | "shield" | "meteor" | "star" | "spark";

interface Palette {
  readonly sky: string;
  readonly skyLow: string;
  readonly fleck: string;
  readonly seam: string;
  readonly ship: string;
  readonly shipEdge: string;
  readonly shield: string;
  readonly stone: string;
  readonly stoneEdge: string;
  readonly crater: string;
  readonly star: string;
  readonly starEdge: string;
}

/** Felt and thread, in the colours of the arcade. Every object stands out from the sky by at least 3 to 1. */
const PALETTES: Readonly<Record<Theme, Palette>> = {
  dark: {
    sky: "#171a30",
    skyLow: "#2b2440",
    fleck: "#7d83b0",
    seam: "#5d5a86",
    ship: "#f08a9d",
    shipEdge: "#ffd9df",
    shield: "#9ccb92",
    stone: "#a98468",
    stoneEdge: "#e2c5a8",
    crater: "#7c5b45",
    star: "#f6c95f",
    starEdge: "#fff0c2",
  },
  light: {
    sky: "#dcebf3",
    skyLow: "#f6ead9",
    fleck: "#9fb9c9",
    seam: "#8fa3ae",
    ship: "#a8324a",
    shipEdge: "#5f1a2b",
    shield: "#3f6b3a",
    stone: "#7d5f4c",
    stoneEdge: "#3b2a20",
    crater: "#5c4434",
    star: "#b8740a",
    starEdge: "#5e3a00",
  },
};

type Paint = (context: CanvasRenderingContext2D, palette: Palette) => void;

interface Shape {
  readonly width: number;
  readonly height: number;
  /** Draws around the middle, in units of the field. */
  readonly paint: Paint;
}

/** All pictures of the game. They are drawn here and nowhere loaded. */
export const SHAPES: Readonly<Record<ShapeName, Shape>> = {
  sky: { width: FIELD.width, height: FIELD.height, paint: paintSky },
  ship: { width: 40, height: 56, paint: paintShip },
  shield: { width: 56, height: 56, paint: paintShield },
  meteor: { width: 44, height: 44, paint: paintMeteor },
  star: { width: 34, height: 34, paint: paintStar },
  spark: { width: 8, height: 8, paint: paintSpark },
};

/** Paints a shape on a canvas of its size, `scale` times as large. */
export function paintShape(
  context: CanvasRenderingContext2D,
  name: ShapeName,
  theme: Theme,
  scale: number,
): void {
  const { width, height, paint } = SHAPES[name];
  context.save();
  context.scale(scale, scale);
  context.translate(width / 2, height / 2);
  context.lineJoin = "round";
  context.lineCap = "round";
  paint(context, PALETTES[theme]);
  context.restore();
}

function outline(points: readonly (readonly [x: number, y: number])[]): Path2D {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  path.closePath();
  return path;
}

/** The corners of a shape around the middle, by the distance of each one. */
function around(distances: readonly number[], turn = -Math.PI / 2): Path2D {
  return outline(
    distances.map((distance, index) => {
      const angle = turn + (index / distances.length) * 2 * Math.PI;
      return [distance * Math.cos(angle), distance * Math.sin(angle)];
    }),
  );
}

function fillPatch(
  context: CanvasRenderingContext2D,
  path: Path2D,
  fill: string,
  edge: string,
): void {
  context.fillStyle = fill;
  context.fill(path);
  context.strokeStyle = edge;
  context.lineWidth = 1.5;
  context.stroke(path);
}

/** A seam a little inside of the edge. */
function stitch(
  context: CanvasRenderingContext2D,
  path: Path2D,
  color: string,
  size: number,
): void {
  context.save();
  context.scale(size, size);
  context.strokeStyle = color;
  context.lineWidth = 1.3;
  context.setLineDash([3, 3]);
  context.stroke(path);
  context.restore();
}

/** Only the sky repeats itself from top to bottom, because it moves. */
function paintSky(context: CanvasRenderingContext2D, { sky, skyLow, fleck }: Palette): void {
  const { width, height } = FIELD;
  const gradient = context.createLinearGradient(0, -height / 2, 0, height / 2);
  gradient.addColorStop(0, sky);
  gradient.addColorStop(0.5, skyLow);
  gradient.addColorStop(1, sky);
  context.fillStyle = gradient;
  context.fillRect(-width / 2, -height / 2, width, height);
  // Small cross stitches, spread by the golden ratio, so that they look like chance and are always the same.
  context.strokeStyle = fleck;
  context.lineWidth = 1;
  context.globalAlpha = 0.45;
  for (let index = 1; index <= 46; index += 1) {
    const x = ((index * 0.618034) % 1) * width - width / 2;
    const y = (index / 47) * height - height / 2;
    const size = 1.2 + (index % 3) * 0.5;
    context.beginPath();
    context.moveTo(x - size, y - size);
    context.lineTo(x + size, y + size);
    context.moveTo(x + size, y - size);
    context.lineTo(x - size, y + size);
    context.stroke();
  }
  context.globalAlpha = 1;
}

/** A dart of felt with a loose thread. */
function paintShip(context: CanvasRenderingContext2D, { ship, shipEdge }: Palette): void {
  context.strokeStyle = ship;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, 6);
  context.bezierCurveTo(7, 13, -7, 17, 0, 25);
  context.stroke();
  const dart = outline([
    [0, -18],
    [14, 13],
    [0, 6],
    [-14, 13],
  ]);
  fillPatch(context, dart, ship, shipEdge);
  context.strokeStyle = shipEdge;
  context.lineWidth = 1.3;
  context.setLineDash([3, 3]);
  context.beginPath();
  context.moveTo(0, -12);
  context.lineTo(0, 4);
  context.stroke();
  context.setLineDash([]);
}

/** A seam around the ship that says that nothing can happen to it. */
function paintShield(context: CanvasRenderingContext2D, { shield }: Palette): void {
  context.strokeStyle = shield;
  context.lineWidth = 2.5;
  context.setLineDash([7, 5]);
  context.beginPath();
  context.arc(0, 0, 24, 0, 2 * Math.PI);
  context.stroke();
  context.setLineDash([]);
}

/** A rough, nearly round stone with craters. */
function paintMeteor(
  context: CanvasRenderingContext2D,
  { stone, stoneEdge, crater }: Palette,
): void {
  const r = METEOR_RADIUS;
  const edge = around([r, r - 1.5, r + 1, r, r - 2, r, r + 1, r - 1, r - 2, r + 0.5, r - 0.5]);
  fillPatch(context, edge, stone, stoneEdge);
  context.fillStyle = crater;
  for (const [x, y, size] of [
    [-5, -5, 4.5],
    [6, 3, 3.5],
    [-3, 8, 2.5],
    [6, -7, 2],
  ] as const) {
    context.beginPath();
    context.arc(x, y, size, 0, 2 * Math.PI);
    context.fill();
  }
  stitch(context, edge, stoneEdge, 0.82);
}

/** Five points, so that nobody needs the colour to know it from a stone. */
function paintStar(context: CanvasRenderingContext2D, { star, starEdge }: Palette): void {
  const far = STAR_RADIUS + 3;
  const near = STAR_RADIUS / 2;
  const edge = around([far, near, far, near, far, near, far, near, far, near]);
  fillPatch(context, edge, star, starEdge);
  stitch(context, edge, starEdge, 0.55);
}

function paintSpark(context: CanvasRenderingContext2D): void {
  // White, because the effect gives it its colour.
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(0, 0, 3, 0, 2 * Math.PI);
  context.fill();
}

/** The colours that effects and the line of the ship need. */
export function colorOf(theme: Theme, name: "star" | "stone" | "seam" | "ship"): number {
  return Number.parseInt(PALETTES[theme][name].slice(1), 16);
}
