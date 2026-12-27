"use client";

interface TimeInputProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/** Asks for a time in UTC, which the label has to say. */
export function TimeInput({ label, value, onChange }: TimeInputProps) {
  return (
    <label>
      {label}
      <input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}

/** The input has no time zone, and its label says that it is UTC. The time zone of the computer plays no role. */
export function readTime(value: string): string | null {
  return value === "" ? null : new Date(`${value}Z`).toISOString();
}

/** Everything in the panel is in UTC, for all administrators alike. */
export function showTime(instant: string): string {
  return `${instant.slice(0, 16).replace("T", " ")} UTC`;
}
