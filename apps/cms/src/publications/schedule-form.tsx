"use client";

import { Button, useFormModified } from "@payloadcms/ui";
import { useState } from "react";

import { readTime, TimeInput } from "../panel/time.tsx";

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
