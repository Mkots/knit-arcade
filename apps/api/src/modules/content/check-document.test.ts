import { pageDocumentSchema } from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { parseDocument } from "../administration/reasons.ts";
import { bannerSchema, promotionSchema } from "./check-document.ts";

const KB = 1024;
const phone = {
  path: "public/cms/1b2c-phone.webp",
  type: "image/webp",
  width: 800,
  height: 600,
  bytes: 300 * KB,
  alt: { en: "A ball of yarn" },
};
const desktop = { ...phone, width: 1920, height: 640 };
const conditions = {
  target: { kind: "tournament", id: "01986f2e-0d5c-7b1a-9f53-3f1f4d5a7c10" },
  audience: "players",
  levels: { from: 10, to: 20 },
  startsAt: "2027-03-05T00:00:00.000Z",
  endsAt: "2027-03-08T00:00:00.000Z",
  priority: 50,
};
const banner = {
  title: { en: "Meteor weekend" },
  text: { en: "Three days, one sky full of buttons." },
  button: { en: "To the tournament" },
  pictures: { phone, desktop },
  ...conditions,
};
const tilePicture = { ...phone, width: 600, height: 400, bytes: 100 * KB };
const tile = {
  title: { en: "Fresh wool" },
  text: { en: "New hats are in the shop." },
  picture: tilePicture,
  ...conditions,
};
const page = {
  slug: "help",
  title: { en: "Help" },
  description: { en: "How everything works." },
  blocks: { en: [{ kind: "paragraph", content: [{ text: "Ask Purl." }] }] },
};

/** Each reason as its field and its code. */
function check(schema: z.ZodType, document: object): string[] {
  const parsed = parseDocument(schema, document);
  if (parsed.status === "valid") return [];
  return parsed.reasons.map(({ field, code }) => `${field} ${code}`);
}
const checkBanner = (change: object) => check(bannerSchema, { ...banner, ...change });
const checkTile = (change: object) => check(promotionSchema, { ...tile, ...change });
const checkPage = (change: object) => check(pageDocumentSchema, { ...page, ...change });
const text = (length: number) => ({ en: "x".repeat(length) });

const withPhone = (change: object) =>
  checkBanner({ pictures: { phone: { ...phone, ...change }, desktop } });
const withDesktop = (change: object) =>
  checkBanner({ pictures: { phone, desktop: { ...desktop, ...change } } });
const withTile = (change: object) => checkTile({ picture: { ...tilePicture, ...change } });
const withAlt = (one: object | null, other: object | null) =>
  checkBanner({
    pictures: { phone: { ...phone, alt: one }, desktop: { ...desktop, alt: other } },
  });

// [test:lobby-content/fr-005#1]
describe("A banner with a title of 61 characters is refused with its reason, and one of 60 is accepted", () => {
  it("accepts complete documents, and names each part that is missing", () => {
    expect(checkBanner({})).toEqual([]);
    expect(checkTile({})).toEqual([]);
    for (const field of ["title", "text", "button", "pictures", "target", "audience", "priority"]) {
      expect(checkBanner({ [field]: undefined })).toEqual([`${field} required`]);
    }
    expect(checkBanner({ levels: null, startsAt: null, endsAt: null })).toEqual([]);
    expect(checkBanner({ html: "<b>" })).toEqual(["html unknown_field"]);
    expect(checkTile({ button: text(3) })).toEqual(["button unknown_field"]);
  });

  it.each([
    ["title", 60, 40],
    ["text", 140, 80],
  ] as const)("limits the %s", (field, inBanner, inTile) => {
    expect(checkBanner({ [field]: text(inBanner) })).toEqual([]);
    expect(checkBanner({ [field]: text(inBanner + 1) })).toEqual([`${field}.en too_long`]);
    expect(checkTile({ [field]: text(inTile) })).toEqual([]);
    expect(checkTile({ [field]: text(inTile + 1) })).toEqual([`${field}.en too_long`]);
    expect(checkBanner({ [field]: { en: " " } })).toEqual([`${field}.en too_short`]);
    expect(checkBanner({ [field]: {} })).toEqual([`${field}.en required`]);
  });

  it("limits the label of the button and the priority", () => {
    expect(checkBanner({ button: text(24) })).toEqual([]);
    expect(checkBanner({ button: text(25) })).toEqual(["button.en too_long"]);
    expect([0, 100].flatMap((priority) => checkBanner({ priority }))).toEqual([]);
    for (const priority of [-1, 101]) {
      expect(checkBanner({ priority })).toEqual(["priority out_of_range"]);
    }
  });

  it("demands pictures that fit their frames", () => {
    expect(withPhone({ width: 1600, height: 1200 })).toEqual([]);
    // One percent away from the ratio, and more.
    expect(withPhone({ width: 808 })).toEqual([]);
    for (const change of [{ width: 809 }, { width: 796, height: 597 }, { bytes: 300 * KB + 1 }]) {
      expect(withPhone(change)).toEqual(["pictures.phone invalid_picture"]);
    }
    for (const change of [{ height: 600 }, { width: 1917, height: 639 }, { bytes: 300 * KB + 1 }]) {
      expect(withDesktop(change)).toEqual(["pictures.desktop invalid_picture"]);
    }
    for (const change of [{ height: 450 }, { width: 597, height: 398 }, { bytes: 100 * KB + 1 }]) {
      expect(withTile(change)).toEqual(["picture invalid_picture"]);
    }
  });

  it("demands one alternative text, or the mark of a decoration", () => {
    expect(withAlt(null, null)).toEqual([]);
    expect(withAlt(text(125), text(125))).toEqual([]);
    expect(withAlt(text(126), text(126))).toEqual([
      "pictures.phone.alt.en too_long",
      "pictures.desktop.alt.en too_long",
    ]);
    for (const other of [null, text(3)]) {
      expect(withAlt(text(4), other)).toEqual(["pictures.desktop.alt invalid_picture"]);
    }
  });

  it("demands a period and a range that somebody can meet", () => {
    const { startsAt } = banner;
    expect(checkBanner({ endsAt: "2027-03-05T00:00:00.001Z" })).toEqual([]);
    expect(checkBanner({ endsAt: startsAt })).toEqual(["endsAt invalid_period"]);
    expect(checkBanner({ levels: { from: 1, to: 60 } })).toEqual([]);
    expect(checkBanner({ levels: { from: 5, to: 5 } })).toEqual([]);
    expect(checkBanner({ levels: { from: 6, to: 5 } })).toEqual(["levels.to out_of_range"]);
    expect(checkBanner({ levels: { from: 0, to: 61 } })).toEqual([
      "levels.from out_of_range",
      "levels.to out_of_range",
    ]);
    for (const audience of ["guests", "everybody"]) {
      expect(checkBanner({ audience })).toEqual(["levels levels_need_players"]);
      expect(checkBanner({ audience, levels: null })).toEqual([]);
    }
  });

  it("names every reason at once", () => {
    const change = { audience: "guests", endsAt: "2027-03-01T00:00:00.000Z" };
    expect(checkBanner(change).toSorted()).toEqual([
      "endsAt invalid_period",
      "levels levels_need_players",
    ]);
    expect(checkBanner({ ...change, title: text(61), text: undefined }).toSorted()).toEqual([
      "endsAt invalid_period",
      "levels levels_need_players",
      "text required",
      "title.en too_long",
    ]);
  });
});

it("A banner only leads to a place inside of the platform", () => {
  const uuid = "01986f2e-0d5c-7b1a-9f53-3f1f4d5a7c10";
  const accepted = [
    { kind: "game", id: "meteor-rush" },
    { kind: "page", id: uuid },
    ...["games", "tournaments", "rewards", "shop", "rankings", "profile", "register"].map((id) => ({
      kind: "place",
      id,
    })),
  ];
  for (const target of accepted) expect(checkBanner({ target })).toEqual([]);
  for (const target of [
    { kind: "place", id: "https://example.com" },
    { kind: "place", id: "account" },
    { kind: "url", id: "https://example.com" },
    { kind: "page", id: "help" },
    { kind: "game", id: "meteor-rush", href: "https://example.com" },
    "https://example.com",
  ]) {
    expect(checkBanner({ target })).toHaveLength(1);
  }
});

const paragraph = (piece: object) => ({
  blocks: { en: [{ kind: "paragraph", content: [piece] }] },
});

// [test:lobby-content/fr-016#1]
describe("Every allowed element of a page is shown, and any other one is refused", () => {
  it("accepts every element", () => {
    const content = [
      { text: "Plain, " },
      { text: "strong", bold: true, italic: true },
      { text: "inside", target: { kind: "place", id: "games" } },
      { text: "outside", href: "https://example.com/wool?color=red#top" },
    ];
    const en = [
      { kind: "heading", level: 2, content },
      { kind: "heading", level: 3, content },
      { kind: "paragraph", content },
      { kind: "list", ordered: true, items: [content, content] },
      { kind: "list", ordered: false, items: [content] },
      { kind: "picture", picture: phone },
      { kind: "picture", picture: { ...phone, alt: null } },
    ];
    expect(checkPage({ blocks: { en } })).toEqual([]);
  });

  it("refuses everything else, and names its place", () => {
    const { blocks } = page;
    const after = (block: unknown) => checkPage({ blocks: { en: [...blocks.en, block] } });
    for (const kind of ["script", "form", "embed", "html", undefined]) {
      expect(after({ kind, content: [{ text: "x" }] })).toEqual([
        "blocks.en.1.kind content_not_allowed",
      ]);
    }
    expect(after({ kind: "heading", level: 1, content: [{ text: "x" }] })).toHaveLength(1);
    expect(checkPage(paragraph({ text: "x", onclick: "alert(1)" }))).toEqual([
      "blocks.en.0.content.0.onclick unknown_field",
    ]);
    expect(checkPage({ blocks: { en: "<p>text</p>" } })).toEqual(["blocks.en invalid"]);
    // Markup inside of a text is only text.
    expect(checkPage(paragraph({ text: "<script>alert(1)</script>" }))).toEqual([]);
  });

  it("limits the address, the texts and their number", () => {
    for (const slug of ["a", "a-1", "x".repeat(60)]) expect(checkPage({ slug })).toEqual([]);
    for (const slug of ["", "Help", "a--b", "-a", "a_b", "a/b", "x".repeat(61)]) {
      expect(checkPage({ slug })).not.toEqual([]);
    }
    expect(checkPage({ title: text(60), description: text(160) })).toEqual([]);
    expect(checkPage({ title: text(61), description: text(161) })).toEqual([
      "title.en too_long",
      "description.en too_long",
    ]);
    const [block] = page.blocks.en;
    const repeat = (length: number) => ({ blocks: { en: Array.from({ length }, () => block) } });
    expect(checkPage(repeat(200))).toEqual([]);
    expect(checkPage(repeat(201))).toEqual(["blocks.en too_long"]);
    expect(checkPage(repeat(0))).toEqual(["blocks.en too_short"]);
    expect(checkPage(paragraph({ text: "x".repeat(50_000) }))).toEqual([]);
    expect(checkPage(paragraph({ text: "x".repeat(50_001) }))).toEqual(["blocks.en too_long"]);
  });
});

// [test:lobby-content/fr-016-link#1]
it("A page has a link that starts with javascript:", () => {
  for (const href of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,x",
    "http://example.com",
    "//example.com",
    "/games",
    "https:example.com",
    "https:/example.com",
    String.raw`https:\\example.com`,
    "https://user:secret@example.com",
    "https://user@example.com",
    "",
  ]) {
    expect(checkPage(paragraph({ text: "x", href })), href).toEqual([
      "blocks.en.0.content.0.href content_not_allowed",
    ]);
  }
  const target = { kind: "place", id: "games" };
  expect(checkPage(paragraph({ text: "x", href: "https://example.com", target }))).toEqual([
    "blocks.en.0.content.0.href content_not_allowed",
  ]);
});
