import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The rules of WCAG 2.2 level A and AA that the page breaks, or a part of it, with the elements. */
export async function findAccessibilityViolations(page: Page, part = "html"): Promise<string[]> {
  const builder = new AxeBuilder({ page }).include(part).withTags(WCAG_22_AA);
  const { violations } = await builder.analyze();
  return violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target }) => `${id}: ${target.join(" ")}`),
  );
}
