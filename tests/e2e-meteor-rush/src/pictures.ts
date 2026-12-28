import type { Page } from "@playwright/test";

interface Place {
  readonly x: number;
  readonly y: number;
}

interface Difference {
  /** The middle of the changed part, from 0 to 1 in both directions. */
  readonly middle: Place;
  /** How much of a circle around the changed part has changed. It is near to 1 for a stone and much less for a star. */
  readonly roundness: number;
}

/** Compares two pictures of the same size, whatever their colours are. Undefined if they are equal. */
export async function compare(
  page: Page,
  before: Buffer,
  after: Buffer,
): Promise<Difference | undefined> {
  const found = await page.evaluate(
    async (sources) => {
      const pictures = await Promise.all(
        sources.map(async (source) => {
          const bytes = Uint8Array.from(atob(source), (letter) => letter.codePointAt(0) ?? 0);
          const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
          if (context === null) throw new Error("There is no canvas");
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      const [one, other] = pictures;
      if (one === undefined || other === undefined) throw new Error("A picture is missing");
      const CLEARLY = 40;
      const changed: { x: number; y: number }[] = [];
      for (let index = 0; index < one.data.length; index += 4) {
        const distance = [0, 1, 2].reduce(
          (sum, part) =>
            sum + Math.abs((one.data[index + part] ?? 0) - (other.data[index + part] ?? 0)),
          0,
        );
        const pixel = index / 4;
        if (distance > CLEARLY) {
          changed.push({ x: pixel % one.width, y: Math.floor(pixel / one.width) });
        }
      }
      if (changed.length === 0) return null;
      const sum = changed.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }));
      const middle = { x: sum.x / changed.length, y: sum.y / changed.length };
      const radius = changed.reduce(
        (far, { x, y }) => Math.max(far, Math.hypot(x - middle.x, y - middle.y)),
        0,
      );
      return {
        middle: { x: middle.x / one.width, y: middle.y / one.height },
        roundness: changed.length / (Math.PI * radius ** 2),
      };
    },
    [before.toString("base64"), after.toString("base64")],
  );
  return found ?? undefined;
}
