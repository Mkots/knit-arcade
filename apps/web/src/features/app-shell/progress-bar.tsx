import type { ReactElement } from "react";

interface ProgressBarProps {
  /** What makes progress. */
  readonly label: string;
  /** The same as the bar shows, in words. */
  readonly text: string;
  readonly value: number;
  readonly max: number;
}

/** Shows how far something is. The text has to be on the page as well. */
export function ProgressBar({ label, text, value, max }: ProgressBarProps): ReactElement {
  return (
    <progress
      aria-label={label}
      aria-valuetext={text}
      value={value}
      max={max}
      className="border-seam bg-linen [&::-webkit-progress-bar]:bg-linen [&::-webkit-progress-value]:bg-season [&::-moz-progress-bar]:bg-season h-4 w-full appearance-none overflow-hidden rounded-mark border"
    />
  );
}
