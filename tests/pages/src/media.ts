import { once } from "node:events";
import { createServer } from "node:http";

import type { Browser } from "@playwright/test";
import { z } from "zod";

import { MEDIA } from "./addresses.ts";

interface Picture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** About as heavy as the platform allows for this place, so the laboratory measures the worst pictures. */
  readonly bytes: number;
}

export const PICTURES = {
  bannerPhone: { name: "banner-phone", width: 800, height: 600, bytes: 150_000 },
  bannerDesktop: { name: "banner-desktop", width: 1920, height: 640, bytes: 300_000 },
  tile: { name: "tile", width: 600, height: 400, bytes: 60_000 },
  landscape: { name: "landscape", width: 1200, height: 675, bytes: 100_000 },
  landscapeSmall: { name: "landscape-640x360", width: 640, height: 360, bytes: 35_000 },
  square: { name: "square", width: 600, height: 600, bytes: 60_000 },
  item: { name: "item", width: 512, height: 512, bytes: 30_000 },
} as const satisfies Record<string, Picture>;

const describeFile = ({ name, width, height, bytes }: Picture) => ({
  path: `public/cms/${name}.webp`,
  type: "image/webp",
  width,
  height,
  bytes,
});

/** How the platform describes a picture, with the version for small screens that the CMS makes of a wide one. */
export const describePicture = (picture: Picture, small?: Picture) => ({
  ...describeFile(picture),
  ...(small && { small: describeFile(small) }),
  alt: null,
});

/** Draws every picture, and serves them together with an empty page in place of each game. */
export async function startMedia(browser: Browser): Promise<AsyncDisposable> {
  const files = new Map<string, Buffer>();
  for (const picture of Object.values(PICTURES)) {
    files.set(`/media/${describeFile(picture).path}`, await draw(browser, picture));
  }
  const server = createServer(({ url = "/" }, response) => {
    const file = files.get(url);
    if (file !== undefined) {
      response.writeHead(200, {
        "content-type": "image/webp",
        "cache-control": "public, max-age=31536000, immutable",
      });
      response.end(file);
    } else if (url.startsWith("/game")) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end('<!doctype html><html lang="en"><title>Game</title></html>');
    } else {
      response.writeHead(404).end();
    }
  }).listen(Number(new URL(MEDIA).port));
  await once(server, "listening");
  return {
    [Symbol.asyncDispose]: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}

/** A picture with stitches, whose quality is lowered until it is light enough. */
async function draw(browser: Browser, picture: Picture): Promise<Buffer> {
  const page = await browser.newPage();
  try {
    const drawn = await page.evaluate(async ({ width, height, bytes }) => {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("The browser cannot draw");
      for (let y = 0; y < height; y += 8) {
        for (let x = 0; x < width; x += 8) {
          const shade = (x * 13 + y * 7 + ((x * y) % 97)) % 60;
          context.fillStyle = `hsl(${(x / width) * 80 + 330} 45% ${35 + shade / 2}%)`;
          context.fillRect(x, y, 8, 8);
          context.fillStyle = `hsl(${(y / height) * 80} 50% ${50 + shade / 3}%)`;
          context.fillRect(x + (y % 5), y + 2, 4, 5);
        }
      }
      for (let quality = 0.95; quality > 0; quality -= 0.05) {
        const blob = await canvas.convertToBlob({ type: "image/webp", quality });
        if (blob.size <= bytes) return [...new Uint8Array(await blob.arrayBuffer())];
      }
      throw new Error("The picture stays too heavy");
    }, picture);
    return Buffer.from(z.array(z.int()).parse(drawn));
  } finally {
    await page.close();
  }
}
