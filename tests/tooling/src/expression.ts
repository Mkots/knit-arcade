/** Values of a workflow by their names, such as `github.actor`. A name that is missing is empty, as on GitHub. */
export type Context = Record<string, string | boolean>;

const TOKENS =
  /'(?<text>[^']*)'|(?<call>[a-z]+)\((?<inner>(?:'[^']*'|[^()'])*)\)|(?<sign>==|!=|&&|\|\||[!()])|(?<name>[a-z][\w.*-]*)/gi;

type Token = Readonly<Record<string, string | undefined>>;

/**
 * Answers an expression of GitHub Actions for chosen values, so a test can ask what a workflow would do. It knows only what the
 * workflows here use, and fails for everything else.
 */
export function evaluate(expression: string, context: Context): string | boolean {
  const source = expression.replace(/^\s*\$\{\{|\}\}\s*$/g, "").trim();
  const tokens = [...source.matchAll(TOKENS)].map(({ groups = {} }): Token => groups);
  if (source.replaceAll(TOKENS, "").trim() !== "") throw new Error(`Unknown: ${source}`);

  const takes = (sign: string): boolean => {
    if (tokens[0]?.["sign"] !== sign) return false;
    tokens.shift();
    return true;
  };
  const readEither = (): string | boolean => {
    let value = readBoth();
    while (takes("||")) {
      const next = readBoth();
      value = value || next;
    }
    return value;
  };
  const readBoth = (): string | boolean => {
    let value = readComparison();
    while (takes("&&")) {
      const next = readComparison();
      value = value && next;
    }
    return value;
  };
  const readComparison = (): string | boolean => {
    const value = readValue();
    if (takes("==")) return value === readValue();
    if (takes("!=")) return value !== readValue();
    return value;
  };
  const readValue = (): string | boolean => {
    if (takes("!")) return !readValue();
    if (takes("(")) {
      const value = readEither();
      if (!takes(")")) throw new Error(`Not closed: ${source}`);
      return value;
    }
    const token = tokens.shift();
    if (token?.["text"] !== undefined) return token["text"];
    if (token?.["call"] !== undefined) return call(token["call"], token["inner"] ?? "", context);
    if (token?.["name"] !== undefined) return context[token["name"]] ?? "";
    throw new Error(`Not complete: ${source}`);
  };
  const value = readEither();
  if (tokens.length > 0) throw new Error(`Not read to its end: ${source}`);
  return value;
}

function call(name: string, inner: string, context: Context): string | boolean {
  if (name === "cancelled" && inner === "") return context["cancelled"] ?? false;
  const [subject = "", argument = ""] = inner.split(",").map((part) => part.trim());
  if (name === "contains" && subject === "needs.*.result") {
    const results = Object.entries(context).filter(([key]) => /^needs\..+\.result$/.test(key));
    return results.some(([, result]) => `'${result}'` === argument);
  }
  if (name === "format") {
    return subject.replace(/^'|'$/g, "").replace("{0}", String(context[argument] ?? ""));
  }
  throw new Error(`Unknown: ${name}(${inner})`);
}
