import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

interface AccountLayoutProps {
  readonly title: string;
  readonly children: ReactNode;
}

/** The frame of all pages about accounts. */
export function AccountLayout({ title, children }: AccountLayoutProps): ReactElement {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-4 sm:p-6">
      <Link to="/" className="self-start underline">
        Knit Arcade
      </Link>
      <div className="stitched rounded-patch bg-linen flex flex-col gap-6 px-6 py-8 shadow-lg sm:px-8">
        <h1 className="text-3xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
