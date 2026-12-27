import { describe, expect, it } from "vitest";

import { describeListedPage, describeSharing } from "./describe-page.ts";

const context = { language: "en", origin: "https://knit-arcade.example" } as const;
const page = { path: "/pages/help", name: "Help", description: "How everything works." };
const titleOf = (name: string) =>
  describeListedPage(context, { ...page, name }).meta.find(({ title }) => title !== undefined)
    ?.title;
const describeWith = (description: string) =>
  describeListedPage(context, { ...page, description }).meta.find(
    ({ name }) => name === "description",
  )?.content;
const readPicture = (chosen: Parameters<typeof describeSharing>[1]) =>
  describeSharing(context, chosen).find(({ property }) => property === "og:image")?.content;

describe("What search engines read about a page", () => {
  it("has a title of at most 60 characters, with the name of the arcade if there is room", () => {
    expect(titleOf("x".repeat(46))).toBe(`${"x".repeat(46)} – Knit Arcade`);
    expect(titleOf("x".repeat(47))).toBe("x".repeat(47));
    expect(titleOf("x".repeat(60))).toBe("x".repeat(60));
    expect(titleOf("x".repeat(61))).toBe(`${"x".repeat(59)}…`);
  });

  it("has a description of at most 160 characters", () => {
    expect(describeWith("x".repeat(160))).toBe("x".repeat(160));
    expect(describeWith("x".repeat(161))).toBe(`${"x".repeat(159)}…`);
  });

  it("cannot end the element of the structured data", () => {
    const { scripts } = describeListedPage(context, {
      ...page,
      name: "</script><script>alert(1)</script>",
      structured: { type: "WebPage" },
    });
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.children).not.toContain("<");
    expect(JSON.parse(scripts[0]?.children ?? "")).toMatchObject({
      "@type": "WebPage",
      name: "</script><script>alert(1)</script>",
      url: "https://knit-arcade.example/pages/help",
    });
  });
});

it("shares the picture of the editors, and otherwise the one of the application", () => {
  expect(readPicture(undefined)).toBe("https://knit-arcade.example/share.png");
  const url = "https://assets.example/share.webp";
  expect(readPicture({ url, width: 1200, height: 630, alt: null })).toBe(url);
});
