/** A clock for tests. It can be passed wherever a function takes its clock as `() => Date`, and only moves when told. */
export interface TestClock {
  (): Date;
  readonly moveBy: (milliseconds: number) => void;
  readonly moveTo: (instant: Date) => void;
}

export function createClock(start: Date): TestClock {
  let now = start.getTime();
  const move = (instant: number): void => {
    if (Number.isNaN(new Date(instant).getTime())) throw new RangeError("This is no instant");
    now = instant;
  };
  move(now);
  // A copy each time, because a date can be changed by whoever gets it.
  return Object.assign(() => new Date(now), {
    moveBy: (milliseconds: number) => move(now + milliseconds),
    moveTo: (instant: Date) => move(instant.getTime()),
  });
}
