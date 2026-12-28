import { expect, type Locator, test } from "@playwright/test";

import { cardOf, openInStandIn, PREFERENCES } from "./host-stand-in.ts";
import { COMPLETED } from "./views.ts";

const NAMES = ["Ball of yarn", "Button", "Needle", "Thimble", "Scissors", "Mitten", "Hat", "Sheep"];
const LEAST_DIFFERENCE = 0.1;
/** WCAG 2.2 demands it for parts of a picture that are needed to understand it. */
const LEAST_CONTRAST = 3;

/** Which of 64 by 64 points the drawing covers when it has only one color. */
function readShape(card: Locator): Promise<boolean[]> {
  return card.locator("svg").evaluate(async (drawing) => {
    const size = 64;
    const copy = new DOMParser().parseFromString(
      drawing.outerHTML,
      "image/svg+xml",
    ).documentElement;
    copy.setAttribute("width", String(size));
    copy.setAttribute("height", String(size));
    const source = new XMLSerializer()
      .serializeToString(copy)
      .replaceAll(/var\(--[\w-]+\)/g, "#000");
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(source)}`;
    await image.decode();
    const context = new OffscreenCanvas(size, size).getContext("2d");
    if (context === null) throw new Error("This browser cannot draw");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, size, size);
    return Array.from({ length: size * size }, (_, point) => (data[point * 4 + 3] ?? 0) > 127);
  });
}

/** The contrast between the lines of the drawing and the card below. */
function measureContrast(card: Locator): Promise<number> {
  return card.locator("svg").evaluate((drawing) => {
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    const measure = (color: string): number => {
      if (context === null) throw new Error("This browser cannot draw");
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red = 0, green = 0, blue = 0] = [...context.getImageData(0, 0, 1, 1).data]
        .map((value) => value / 255)
        .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const line = measure(getComputedStyle(drawing).stroke);
    const face = measure(getComputedStyle(drawing.parentElement ?? drawing).backgroundColor);
    return (Math.max(line, face) + 0.05) / (Math.min(line, face) + 0.05);
  });
}

// [test:memory-grid/fr-018#1]
test.describe("The eight motifs differ without colour in both themes", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`in the ${theme} theme`, async ({ page }) => {
      const { game } = await openInStandIn(page, {
        preferences: { ...PREFERENCES, theme },
        onReady: ({ start }) => start(COMPLETED),
      });
      const shapes = new Map<string, boolean[]>();
      for (const [motif, name] of NAMES.entries()) {
        const card = cardOf(game, 2 * motif + 1);
        await expect(card).toHaveAccessibleName(new RegExp(`: ${name}, found$`));
        expect(await measureContrast(card), name).toBeGreaterThanOrEqual(LEAST_CONTRAST);
        shapes.set(name, await readShape(card));
      }
      for (const [name, shape] of shapes) {
        for (const [other, otherShape] of shapes) {
          if (name === other) continue;
          const different = shape.filter((isDrawn, point) => isDrawn !== otherShape[point]).length;
          expect(different / shape.length, `${name} and ${other}`).toBeGreaterThanOrEqual(
            LEAST_DIFFERENCE,
          );
        }
      }
    });
  }
});
