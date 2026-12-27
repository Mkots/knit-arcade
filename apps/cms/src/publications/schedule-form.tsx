"use client";

import { Button, useFormModified } from "@payloadcms/ui";
import { useState } from "react";

interface Times {
  readonly publishAt: string | null;
  readonly withdrawAt: string | null;
}

interface ScheduleFormProps {
  readonly canWithdraw: boolean;
  readonly isBusy: boolean;
  readonly onSchedule: (times: Times) => void;
}

/** Chooses when the saved version goes live, and when the document ends. */
export function ScheduleForm({ canWithdraw, isBusy, onSchedule }: ScheduleFormProps) {
  const isModified = useFormModified();
  const [publishAt, setPublishAt] = useState("");
  const [withdrawAt, setWithdrawAt] = useState("");
  const isEmpty = publishAt === "" && withdrawAt === "";
  return (
    <fieldset>
      <legend>Schedule</legend>
      <TimeInput label="Publish at (UTC)" value={publishAt} onChange={setPublishAt} />
      {canWithdraw && (
        <TimeInput label="Withdraw at (UTC)" value={withdrawAt} onChange={setWithdrawAt} />
      )}
      <Button
        buttonStyle="secondary"
        disabled={isBusy || isModified || isEmpty}
        onClick={() =>
          onSchedule({ publishAt: readTime(publishAt), withdrawAt: readTime(withdrawAt) })
        }
      >
        Schedule
      </Button>
    </fieldset>
  );
}

interface TimeInputProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function TimeInput({ label, value, onChange }: TimeInputProps) {
  return (
    <label style={{ display: "block" }}>
      {label}{" "}
      <input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}

/** The input has no time zone, and its label says that it is UTC. The time zone of the computer plays no role. */
function readTime(value: string): string | null {
  return value === "" ? null : new Date(`${value}Z`).toISOString();
}
