/** Left out on purpose, so that one text of the settings page shows the fallback to English. */
const MISSING = "deviceNote";

const mark = (text: string): string => `⟦${text}⟧`;

/** Every English text between brackets, except for the one that is missing. */
export function markTexts<T extends object>(texts: T): Partial<T> {
  return new Proxy(texts, {
    ownKeys: (target) => Reflect.ownKeys(target).filter((name) => name !== MISSING),
    get: (target, name): unknown => {
      const text: unknown = Reflect.get(target, name);
      if (typeof text === "string") return mark(text);
      if (typeof text !== "function") return text;
      return (...values: unknown[]) => mark(String(Reflect.apply(text, undefined, values)));
    },
  });
}
