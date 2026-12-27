"use client";

import "./frame.css";
import type { ReactNode } from "react";

/** Gives forms, tables and dialogs of our own a look that fits the panel. */
export function Frame({ children }: { readonly children: ReactNode }) {
  return <div className="arcade">{children}</div>;
}
