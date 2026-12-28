import { describe, expect, it } from "vitest";

import { keepBlocks, readBlocks } from "./rich-text.ts";

const text = (content: string, format = 0) => ({ type: "text", text: content, format });
const element = (type: string, children: object[], more: object = {}) => ({
  type,
  children,
  ...more,
});
const paragraph = (...children: object[]) => element("paragraph", children);
const link = (fields: object) => element("link", [text("here", 1)], { fields });
const read = (...children: object[]) => readBlocks({ root: element("root", children) });

describe("the text of the editor", () => {
  it("becomes headings, paragraphs and lists", () => {
    const { blocks, reasons } = read(
      element("heading", [text("Beads")], { tag: "h3" }),
      paragraph(text("a"), text("b", 1), text("c", 2), text("d", 3)),
      element("list", [element("listitem", [text("one")])], { listType: "number" }),
      element("list", [element("listitem", [text("two")])], { listType: "bullet" }),
    );
    expect(reasons).toEqual([]);
    expect(blocks).toEqual([
      { kind: "heading", level: 3, content: [{ text: "Beads" }] },
      {
        kind: "paragraph",
        content: [
          { text: "a" },
          { text: "b", bold: true },
          { text: "c", italic: true },
          { text: "d", bold: true, italic: true },
        ],
      },
      { kind: "list", ordered: true, items: [[{ text: "one" }]] },
      { kind: "list", ordered: false, items: [[{ text: "two" }]] },
    ]);
  });

  it("keeps the target of each link, also of one that is not complete", () => {
    const { blocks } = read(
      paragraph(
        link({ linkType: "custom", url: " https://example.com/a " }),
        link({ linkType: "target", target: { kind: "place", place: "shop", identifier: "old" } }),
        link({ linkType: "target", target: { kind: "game", identifier: "memory-grid" } }),
        link({ linkType: "target", url: "https://example.com" }),
        link({ linkType: "custom" }),
      ),
    );
    const here = { text: "here", bold: true };
    expect(blocks).toEqual([
      {
        kind: "paragraph",
        content: [
          { ...here, href: "https://example.com/a" },
          { ...here, target: { kind: "place", id: "shop" } },
          { ...here, target: { kind: "game", id: "memory-grid" } },
          { ...here, target: null },
          { ...here, href: "" },
        ],
      },
    ]);
  });

  it("has no blocks for empty paragraphs, and none at all without a text", () => {
    expect(read(paragraph(), paragraph(text("a")), paragraph()).blocks).toHaveLength(1);
    expect(read(paragraph()).blocks).toEqual([]);
    expect(readBlocks(null).blocks).toBeNull();
  });

  it("is not changed without a word where the platform knows nothing like it", () => {
    const inner = element("list", [element("listitem", [text("deep")])], { listType: "bullet" });
    const nested = element(
      "list",
      [element("listitem", [text("a")]), element("listitem", [inner])],
      {
        listType: "bullet",
      },
    );
    expect(read(paragraph(text("a")), nested).reasons).toMatchObject([
      { field: "1.items.1", code: "content_not_allowed" },
    ]);
    expect(read(element("quote", [text("a")])).blocks).toEqual([{ kind: "quote" }]);
  });

  it("names the place of a picture without its text alternative", () => {
    const picture = {
      prefix: "public/cms",
      _objectKey: "key",
      filename: "wool.webp",
      mimeType: "image/webp",
      filesize: 900,
      width: 60,
      height: 40,
    };
    const block = { type: "block", fields: { blockType: "picture", picture } };
    const { blocks, reasons } = read(paragraph(text("a")), block);
    expect(blocks).toMatchObject([
      { kind: "paragraph" },
      { kind: "picture", picture: { path: "public/cms/key/wool.webp", bytes: 900 } },
    ]);
    expect(reasons).toMatchObject([{ field: "1.picture.alt", code: "required" }]);
  });
});

it("says that the picture of a text was deleted", () => {
  const block = { type: "block", fields: { blockType: "picture", picture: "wool" } };
  expect(read(block)).toMatchObject({
    blocks: [{ kind: "picture", picture: { id: "wool" } }],
    reasons: [{ field: "0.picture", code: "required" }],
  });
});

it("Blocks in force come back from the editor as they were", () => {
  const blocks = [
    { kind: "heading", level: 2, content: [{ text: "Title" }] },
    {
      kind: "paragraph",
      content: [
        { text: "one", bold: true },
        { text: "\n" },
        { text: "two", italic: true, target: { kind: "page", id: "p" } },
        { text: "three", href: "https://example.com" },
      ],
    },
    { kind: "list", ordered: true, items: [[{ text: "a" }], [{ text: "b" }]] },
    { kind: "picture", picture: { path: "public/cms/a.webp", alt: null } },
  ];
  expect(readBlocks(keepBlocks(blocks))).toEqual({ blocks, reasons: [] });
});
