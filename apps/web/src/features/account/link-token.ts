import { useEffect, useState } from "react";

const TOKEN = /^#token=(.*)$/;
const FORM = /^[\w-]{43}$/;

/** Tells whether a text can be a secret at all. A mail program may have cut the link. */
export function isLinkToken(text: string): boolean {
  return FORM.test(text);
}

/**
 * The secret of the link with which the page was opened. Nobody knows it before the page runs in the browser (undefined), and a
 * page that was opened in another way has none (null). It is taken out of the address at once, so that it does not stay in the
 * history or in a picture of the screen, and nothing is sent.
 */
export function useLinkToken(): string | null | undefined {
  const [token, setToken] = useState<string | null>();
  useEffect(() => {
    const read = (): void => {
      const [, found = null] = TOKEN.exec(location.hash) ?? [];
      if (found !== null)
        history.replaceState(history.state, "", location.pathname + location.search);
      setToken((known) => found ?? known ?? null);
    };
    read();
    // Another link in the same tab only changes the fragment.
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  return token;
}
