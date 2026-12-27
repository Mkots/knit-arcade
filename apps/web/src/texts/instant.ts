/** Complete times. A language may want other brackets or another order. */
export const instantTexts = {
  en: {
    local: (time: string) => time,
    utc: (time: string) => `${time} UTC`,
    both: (local: string, utc: string) => `${local} (${utc} UTC)`,
  },
};
