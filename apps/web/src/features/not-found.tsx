import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

export function NotFound(): ReactElement {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="text-3xl font-bold">A dropped stitch</h1>
      <p>There is nothing at this address.</p>
      <Link to="/" className="underline">
        Back to the start page
      </Link>
    </main>
  );
}
