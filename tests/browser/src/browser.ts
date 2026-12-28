interface Browser {
  readonly channel?: "chrome";
  readonly launchOptions?: { readonly executablePath: string };
}

/**
 * The browser of all tests is the installed Google Chrome, which most visitors have. A machine without it can name another
 * Chromium, but the results of CI are evidence, so nothing may replace the browser there.
 */
// [impl:fast-verification/fr-004#1]
export function chooseBrowser(environment: Readonly<Record<string, string | undefined>>): Browser {
  const path = environment["CHROMIUM_PATH"];
  if (path === undefined || path === "") return { channel: "chrome" };
  if (environment["CI"] !== undefined) {
    throw new Error("CI tests in Google Chrome, so CHROMIUM_PATH must not name another browser");
  }
  return { launchOptions: { executablePath: path } };
}
