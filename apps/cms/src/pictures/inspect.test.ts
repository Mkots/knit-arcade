import { describe, expect, it } from "vitest";

import { inspectPicture } from "./inspect.ts";

/** Pictures of 23 × 11 pixels, written by Pillow. */
const SAMPLES = [
  [
    "a PNG",
    "image/png",
    "iVBORw0KGgoAAAANSUhEUgAAABcAAAALCAIAAAAbXIEXAAAAGUlEQVR4nGM8IWfDQDFgotyIUVNGTRkQUwCK0QE4zvvXiAAAAABJRU5ErkJggg==",
  ],
  [
    "a JPEG",
    "image/jpeg",
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVVaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wAARCAALABcDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCOiiikdAUUUUAf/9k=",
  ],
  [
    "a progressive JPEG with metadata",
    "image/jpeg",
    "/9j/4AAQSkZJRgABAQAAAQABAAD/4QAqRXhpZgAATU0AKgAAAAgAAQEOAAIAAAAIAAAAGgAAAABrbml0dGVkAP/bAEMAUDc8RjwyUEZBRlpVUF94yIJ4bm549a+5kcj////////////////////////////////////////////////////bAEMBVVpaeGl464KC6//////////////////////////////////////////////////////////////////////////CABEIAAsAFwMBIgACEQEDEQH/xAAVAAEBAAAAAAAAAAAAAAAAAAAAAv/EABYBAQEBAAAAAAAAAAAAAAAAAAABA//aAAwDAQACEAMQAAABkTQD/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQABBQJf/8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAwEBPwE//8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAgEBPwE//8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQAGPwJf/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQABPyFf/9oADAMBAAIAAwAAABAIL//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QP//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QP//EABQQAQAAAAAAAAAAAAAAAAAAACD/2gAIAQEAAT8QX//Z",
  ],
  [
    "a lossy WebP",
    "image/webp",
    "UklGRjoAAABXRUJQVlA4IC4AAADQAgCdASoXAAsAP3Ggxli0q6ejsAgCkC4JQBadBaSAAP7eD7fvtt78PNX4NUAA",
  ],
  ["a lossless WebP", "image/webp", "UklGRh4AAABXRUJQVlA4TBEAAAAvFoACAAdQjyKXp/+BiOh/AAA="],
  [
    "a WebP with metadata",
    "image/webp",
    "UklGRogAAABXRUJQVlA4WAoAAAAYAAAAFgAACgAAQUxQSAoAAAABB1C8iAhERP8DVlA4IC4AAADQAgCdASoXAAsAP3Ggxli0q6ejsAgCkC4JQBadBaSAAP7eD7fvtt78PNX4NUAARVhJRiIAAABNTQAqAAAACAABAQ4AAgAAAAgAAAAaAAAAAGtuaXR0ZWQA",
  ],
  [
    "an AVIF",
    "image/avif",
    "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAJQAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAFwAAAAsAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAALW1kYXQSAAoJGBDtTRAQ0GhAMhYex4eFWd///+LAAACusZybttpUsVKE",
  ],
  [
    "an AVIF with transparency",
    "image/avif",
    "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAGGbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAHAAAAAJQACAAAAAQAAAa4AAAASAAAAQmlpbmYAAAAAAAIAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAABppbmZlAgAAAAACAABhdjAxQWxwaGEAAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAADDaXBycAAAAJ1pcGNvAAAAFGlzcGUAAAAAAAAAFwAAAAsAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAAA5waXhpAAAAAAEIAAAADGF2MUOBABwAAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAeaXBtYQAAAAAAAAACAAEEAQKDBAACBAEFhgcAAAA/bWRhdBIACgUYEO1MKjIHHkD/8QAFQBIACgkYEO1NEBDQaEAyFh7Hh4VZ3///4sAAAK6xnJu22lSxUoQ=",
  ],
] as const;

const read = (base64: string) => Buffer.from(base64, "base64");

describe("the type and size of a picture", () => {
  it.each(SAMPLES)("are read from %s", (_name, type, base64) => {
    expect(inspectPicture(read(base64))).toMatchObject({ type, width: 23, height: 11 });
  });

  it.each(SAMPLES)("are not invented for %s that ends early", (_name, _type, base64) => {
    const file = read(base64);
    for (const length of [0, 1, 4, 12, 16])
      expect(inspectPicture(file.subarray(0, length))).toBe(undefined);
  });

  it.each([
    ["a text", "This is no picture"],
    ["an SVG", '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'],
    ["a GIF", "GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000"],
    ["a film", "\u0000\u0000\u0000\u0018ftypisom\u0000\u0000\u0002\u0000isommp42 and more"],
    ["another RIFF file", "RIFF\u0000\u0000\u0000\u0000WAVEfmt and more bytes than any header"],
  ])("do not exist for %s", (_name, content) => {
    expect(inspectPicture(Buffer.from(content, "latin1"))).toBe(undefined);
  });

  it("do not exist for a picture without a side", () => {
    const file = read(SAMPLES[0][2]);
    file.writeUInt32BE(0, 16);
    expect(inspectPicture(file)).toBe(undefined);
  });
});
