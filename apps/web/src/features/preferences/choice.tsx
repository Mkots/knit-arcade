import { useHydrated } from "@tanstack/react-router";
import type { ReactElement } from "react";

interface ChoiceProps<T extends string> {
  readonly name: string;
  readonly title: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly text: string }[];
  readonly onChange: (value: T) => void;
}

/** One value out of a few. Until the application starts, nobody knows the value, and nothing would react. */
export function Choice<T extends string>({
  name,
  title,
  value,
  options,
  onChange,
}: ChoiceProps<T>): ReactElement {
  const isStarted = useHydrated();
  return (
    <fieldset disabled={!isStarted}>
      <legend className="text-xl font-bold">{title}</legend>
      {options.map((option) => (
        <label key={option.value} className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name={name}
            className="accent-berry size-5"
            checked={isStarted && option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.text}
        </label>
      ))}
    </fieldset>
  );
}
