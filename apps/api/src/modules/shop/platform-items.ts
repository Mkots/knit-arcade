import type { ItemDocument, ItemType } from "@knit-arcade/contracts";

interface PlatformItem {
  readonly id: string;
  readonly document: ItemDocument;
}

/** The last part of the identifier, which never changes. */
const identify = (number: number): string =>
  `00000000-0000-7000-8015-${String(number).padStart(12, "0")}`;

const PICTURE_SIZES = {
  avatar: { width: 512, height: 512 },
  frame: { width: 512, height: 512 },
  background: { width: 1536, height: 512 },
} as const;

interface Description extends Pick<ItemDocument, "type" | "rarity"> {
  readonly name: string;
  readonly description: string;
  /** The name of the file in `apps/web/public/items` without its ending. */
  readonly file: string;
  /** The size of the file. */
  readonly bytes: number;
  readonly alt: string;
}

function describe(
  number: number,
  origin: "starter" | "level",
  { type, rarity, name, description, file, bytes, alt }: Description,
): PlatformItem {
  const picture = {
    path: `items/${file}.webp`,
    ...PICTURE_SIZES[type],
    type: "image/webp" as const,
    bytes,
    alt: { en: alt },
  };
  const document: ItemDocument = {
    type,
    rarity,
    origin,
    name: { en: name },
    description: { en: description },
    picture,
    saleStartsAt: null,
    saleEndsAt: null,
  };
  return { id: identify(number), document };
}

/** Every player owns these from the beginning. */
// [impl:shop/fr-012#1]
const STARTER_ITEMS = [
  describe(1, "starter", {
    type: "avatar",
    rarity: "common",
    name: "Button Fox",
    description: "Sees the world through two mismatched holes.",
    file: "button-fox",
    bytes: 39_032,
    alt: "A felt fox with button eyes and a cream collar",
  }),
  describe(2, "starter", {
    type: "avatar",
    rarity: "common",
    name: "Woolly Owl",
    description: "Stays up late to finish one more row.",
    file: "woolly-owl",
    bytes: 40_040,
    alt: "A knitted owl with golden button eyes",
  }),
  describe(3, "starter", {
    type: "avatar",
    rarity: "common",
    name: "Thimble Mouse",
    description: "Never works without a helmet.",
    file: "thimble-mouse",
    bytes: 38_616,
    alt: "A grey felt mouse with a thimble on its head",
  }),
  describe(4, "starter", {
    type: "frame",
    rarity: "common",
    name: "Plain Hem",
    description: "Straight, simple and neatly finished.",
    file: "plain-hem",
    bytes: 33_392,
    alt: "A linen hem with two rows of stitches",
  }),
  describe(5, "starter", {
    type: "background",
    rarity: "common",
    name: "Linen Room",
    description: "A quiet place with a chair and good light.",
    file: "linen-room",
    bytes: 125_396,
    alt: "A linen room with an armchair, a window and balls of yarn",
  }),
];

/** Rewards for the first levels. Which level gives which item is decided where levels are. */
// [impl:shop/fr-019#1]
const LEVEL_ITEMS = [
  describe(6, "level", {
    type: "avatar",
    rarity: "common",
    name: "Bobbin Hedgehog",
    description: "Finds every lost thread, usually with its back.",
    file: "bobbin-hedgehog",
    bytes: 39_410,
    alt: "A hedgehog with a red bobbin stuck in its spines",
  }),
  describe(7, "level", {
    type: "frame",
    rarity: "common",
    name: "Running Stitch",
    description: "Over, under, and on to the next corner.",
    file: "running-stitch",
    bytes: 25_472,
    alt: "A blue felt frame with a yellow running stitch",
  }),
  describe(8, "level", {
    type: "background",
    rarity: "common",
    name: "Yarn Basket",
    description: "Six colours and a pair of needles.",
    file: "yarn-basket",
    bytes: 114_166,
    alt: "A woven basket full of colourful balls of yarn",
  }),
  describe(9, "level", {
    type: "avatar",
    rarity: "common",
    name: "Patchwork Cat",
    description: "Made of the best leftovers.",
    file: "patchwork-cat",
    bytes: 31_914,
    alt: "A cat sewn from colourful patches with one button eye",
  }),
  describe(10, "level", {
    type: "frame",
    rarity: "rare",
    name: "Cable Knit",
    description: "Twisted by hand, one crossing at a time.",
    file: "cable-knit",
    bytes: 33_972,
    alt: "A cream knitted frame with twisted cables",
  }),
  describe(11, "level", {
    type: "background",
    rarity: "rare",
    name: "Button Shelf",
    description: "Sorted by nobody, loved by everybody.",
    file: "button-shelf",
    bytes: 86_064,
    alt: "Three wooden shelves with buttons and jars of buttons",
  }),
  describe(12, "level", {
    type: "avatar",
    rarity: "rare",
    name: "Felt Badger",
    description: "Serious about seams.",
    file: "felt-badger",
    bytes: 32_510,
    alt: "A black and white felt badger with a yellow collar",
  }),
  describe(13, "level", {
    type: "frame",
    rarity: "rare",
    name: "Moss Stitch",
    description: "Soft and green on every side.",
    file: "moss-stitch",
    bytes: 32_980,
    alt: "A green frame in moss stitch with two red buttons",
  }),
  describe(14, "level", {
    type: "background",
    rarity: "rare",
    name: "Lantern Loom",
    description: "The pattern grows as long as the lights burn.",
    file: "lantern-loom",
    bytes: 84_442,
    alt: "A loom with a colourful cloth between glowing lanterns",
  }),
  describe(15, "level", {
    type: "avatar",
    rarity: "epic",
    name: "Crochet Dragon",
    description: "Breathes fluff instead of fire.",
    file: "crochet-dragon",
    bytes: 40_562,
    alt: "A green crocheted dragon with orange wings",
  }),
  describe(16, "level", {
    type: "frame",
    rarity: "epic",
    name: "Golden Thread",
    description: "Spun for those who stayed until the last stitch.",
    file: "golden-thread",
    bytes: 34_170,
    alt: "A dark red frame embroidered with golden thread",
  }),
  describe(17, "level", {
    type: "background",
    rarity: "epic",
    name: "Night Quilt",
    description: "Every star is sewn on.",
    file: "night-quilt",
    bytes: 57_476,
    alt: "A quilted night sky with golden stars and a moon",
  }),
];

/** What exists without a publication. Administrators can change texts and pictures later. */
export const PLATFORM_ITEMS: readonly PlatformItem[] = [...STARTER_ITEMS, ...LEVEL_ITEMS];

/** What a player wears who has chosen nothing. */
export const DEFAULT_ITEMS: Readonly<Record<ItemType, string>> = {
  avatar: identify(1),
  frame: identify(4),
  background: identify(5),
};
