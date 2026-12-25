import type { ReactElement } from "react";

/** Says nothing about the cause, because the error may contain details of the server. */
export function UnexpectedError(): ReactElement {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="text-3xl font-bold">A tangled thread</h1>
      <p>Something went wrong. Please try again in a moment.</p>
      <a href="/" className="underline">
        Back to the start page
      </a>
    </main>
  );
}
