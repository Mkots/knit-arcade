/** What the first bytes of a file say. Its name and the type that a browser sends say nothing. */
interface PictureFacts {
  readonly type: "image/jpeg" | "image/png" | "image/webp" | "image/avif";
  readonly ending: "jpg" | "png" | "webp" | "avif";
  readonly width: number;
  readonly height: number;
}

type Size = Pick<PictureFacts, "width" | "height">;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Finds the type and the size of a picture, or nothing if the file is none of the four types. */
export function inspectPicture(file: Buffer): PictureFacts | undefined {
  try {
    if (file.subarray(0, 8).equals(PNG_SIGNATURE) && textAt(file, 12) === "IHDR")
      return facts("image/png", "png", {
        width: file.readUInt32BE(16),
        height: file.readUInt32BE(20),
      });
    if (file.readUInt16BE(0) === 0xffd8) return facts("image/jpeg", "jpg", readJpeg(file));
    if (textAt(file, 0) === "RIFF" && textAt(file, 8) === "WEBP")
      return facts("image/webp", "webp", readWebp(file));
    if (textAt(file, 4) === "ftyp" && isAvif(file))
      return facts("image/avif", "avif", readAvif(file));
    return undefined;
  } catch (error) {
    // The file ends within its header.
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

function facts(
  type: PictureFacts["type"],
  ending: PictureFacts["ending"],
  size: Size | undefined,
): PictureFacts | undefined {
  if (size === undefined || size.width === 0 || size.height === 0) return undefined;
  return { type, ending, ...size };
}

function textAt(file: Buffer, offset: number): string {
  return file.toString("latin1", offset, offset + 4);
}

/** The size is in the "start of frame", behind any number of other segments. */
function readJpeg(file: Buffer): Size | undefined {
  let offset = 2;
  while (file.readUInt8(offset) === 0xff) {
    const marker = file.readUInt8(offset + 1);
    if (isStartOfFrame(marker))
      return { height: file.readUInt16BE(offset + 5), width: file.readUInt16BE(offset + 7) };
    // A byte 0xff may repeat before a marker. Every other segment names its length.
    offset += marker === 0xff ? 1 : 2 + file.readUInt16BE(offset + 2);
  }
  return undefined;
}

function isStartOfFrame(marker: number): boolean {
  const isTable = marker === 0xc4 || marker === 0xc8 || marker === 0xcc;
  return marker >= 0xc0 && marker <= 0xcf && !isTable;
}

function readWebp(file: Buffer): Size | undefined {
  switch (textAt(file, 12)) {
    case "VP8X":
      return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 };
    case "VP8L": {
      const bits = file.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    case "VP8 ":
      return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
    default:
      return undefined;
  }
}

/** The brands of the file are in its first box. */
function isAvif(file: Buffer): boolean {
  const brands = file.toString("latin1", 8, Math.min(file.readUInt32BE(0), 256));
  return brands.includes("avif") || brands.includes("avis");
}

/** Every part of the picture has a size in a box "ispe". A thumbnail or a tile is never larger than the whole. */
function readAvif(file: Buffer): Size | undefined {
  let largest: Size | undefined;
  let offset = file.indexOf("ispe", 0, "latin1");
  while (offset !== -1) {
    const size = { width: file.readUInt32BE(offset + 8), height: file.readUInt32BE(offset + 12) };
    if (largest === undefined || size.width * size.height > largest.width * largest.height)
      largest = size;
    offset = file.indexOf("ispe", offset + 4, "latin1");
  }
  return largest;
}
