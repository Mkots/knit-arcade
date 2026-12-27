/** What the load test measures in milliseconds. */
export const MEASURES = ["command", "data", "start", "settlement", "page"] as const;
export type Measure = (typeof MEASURES)[number];

interface TimeLimit {
  readonly name: string;
  readonly p95: number;
  readonly p99: number;
}

export const TIME_LIMITS: Readonly<Record<Measure, TimeLimit>> = {
  command: { name: "command", p95: 100, p99: 200 },
  data: { name: "reading data", p95: 150, p99: 400 },
  start: { name: "start of a session", p95: 500, p99: 1000 },
  settlement: { name: "settlement of a session", p95: 300, p99: 800 },
  page: { name: "rendered page", p95: 400, p99: 900 },
};

/** The share of requests and commands that fail has to stay below this. */
export const FAILED_SHARE = 0.001;

/** The processors of production, and the mean share of them that may be in use. */
export const PROCESSORS = 4;
export const PROCESSOR_SHARE = 0.7;

/** This share of the commands has to leave the generator at most so late. Otherwise its own delay would hide the one of the platform. */
export const PUNCTUAL_SHARE = 0.99;
export const PUNCTUAL_MS = 50;
