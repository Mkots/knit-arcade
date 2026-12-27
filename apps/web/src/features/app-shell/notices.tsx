import { type Notice, NoticeList } from "@knit-arcade/ui";
import { useRouter } from "@tanstack/react-router";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";

/** Further notices wait in their order. */
const VISIBLE = 3;

interface Notices {
  readonly notices: readonly Notice[];
  readonly show: (text: string) => void;
  readonly close: (id: string) => void;
}

const NoticesContext = createContext<Notices | undefined>(undefined);

/** Keeps the notices until the visitor closes them or goes to another page. */
export function NoticesProvider({ children }: { readonly children: ReactNode }): ReactElement {
  const router = useRouter();
  const [notices, setNotices] = useState<readonly Notice[]>([]);

  useEffect(
    () =>
      router.subscribe("onBeforeLoad", ({ pathChanged }) => {
        if (pathChanged) setNotices([]);
      }),
    [router],
  );

  const show = useCallback((text: string) => {
    setNotices((others) => [...others, { id: crypto.randomUUID(), text }]);
  }, []);
  const close = useCallback((id: string) => {
    setNotices((others) => others.filter((notice) => notice.id !== id));
  }, []);
  const value = useMemo(() => ({ notices, show, close }), [notices, show, close]);
  return <NoticesContext value={value}>{children}</NoticesContext>;
}

/** Tells the visitor about something that happened. */
export function useNotices(): Notices {
  const notices = useContext(NoticesContext);
  if (notices === undefined) throw new Error("There is no provider for notices");
  return notices;
}

export function VisibleNotices(): ReactElement {
  const texts = useTexts(shellTexts);
  const { notices, close } = useNotices();
  return (
    <NoticeList
      notices={notices.slice(0, VISIBLE)}
      closeLabel={texts.closeNotice}
      onClose={close}
    />
  );
}
