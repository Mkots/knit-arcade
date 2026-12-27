import type { ReactElement } from "react";

interface ProgressBarProps {
  /** What the way leads to. */
  readonly label: string;
  /** The same as the bar in words. It is also visible next to it, because the bar is never the only carrier. */
  readonly text: string;
  readonly value: number;
  readonly max: number;
}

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
