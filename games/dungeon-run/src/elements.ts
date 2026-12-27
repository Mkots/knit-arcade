type Child = Node | string;

/** Creates an element with its attributes. A boolean one is there or not. */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string | boolean>> = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) created.setAttribute(name, "");
    else if (value !== false) created.setAttribute(name, value);
  }
  created.append(...children);
  return created;
}

export function button(
  onClick: () => void,
  attributes: Readonly<Record<string, string | boolean>> = {},
): HTMLButtonElement {
  const created = element("button", { type: "button", ...attributes });
  created.addEventListener("click", onClick);
  return created;
}

/** A heading that gets the focus when its part appears, so that it is read out. */
export function heading(level: "h1" | "h2", attributes = {}): HTMLHeadingElement {
  return element(level, { tabindex: "-1", ...attributes });
}

/** Leaves the page alone if nothing changed, because assistive technology follows each change. */
export function setText(target: Node, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}

export function pictureOf(svg: string, attributes = {}): HTMLImageElement {
  return element("img", { alt: "", src: toAddress(svg), ...attributes });
}

export function toAddress(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
