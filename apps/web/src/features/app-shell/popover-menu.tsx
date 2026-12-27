import { type MouseEvent, type ReactElement, type ReactNode, useId } from "react";

interface PopoverMenuProps {
  readonly name: string;
  readonly symbol: ReactNode;
  /** The entries of the list. Each link has `closeMenu` for its click. */
  readonly children: ReactNode;
}

/** A list of links behind a button. The browser opens and closes it, also without scripts. */
export function PopoverMenu({ name, symbol, children }: PopoverMenuProps): ReactElement {
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className="rounded-patch border-seam bg-wool flex min-h-11 items-center gap-2 border px-4"
      >
        {symbol}
        {name}
      </button>
      <nav
        id={id}
        popover="auto"
        aria-label={name}
        className="menu rounded-patch bg-linen border-seam text-ink shadow-patch open:animate-appear border p-2"
      >
        <ul>{children}</ul>
      </nav>
    </>
  );
}

/** The document stays when a link is followed, so the menu around it has to go. */
export function closeMenu({ currentTarget }: MouseEvent<HTMLElement>): void {
  currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
}
