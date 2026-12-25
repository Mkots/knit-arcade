import type { PropsWithChildren, ReactNode } from "react";

import "../src/theme.css";

// Ladle only finds constants here.
export const Provider = ({ children }: PropsWithChildren): ReactNode => children;
