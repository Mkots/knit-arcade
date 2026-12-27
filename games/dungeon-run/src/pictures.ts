import type { HeroColour } from "./journal.ts";

/** All pictures are drawn here, on a square of 64 by 64. None of them comes from anywhere else. */

export type Pose = "standing" | "attacking" | "hurt";
export type Theme = "light" | "dark";

const INK = "#2b1d16";
const SKIN = "#f2d3ae";
const WOOL: Readonly<Record<HeroColour, { readonly wool: string; readonly stitch: string }>> = {
  berry: { wool: "#c8455f", stitch: "#96283f" },
  moss: { wool: "#6fa564", stitch: "#457a3c" },
  honey: { wool: "#e5ab3c", stitch: "#ad7614" },
  sky: { wool: "#5d9bc9", stitch: "#33709c" },
};

const GROUND = {
  light: {
    cloth: "#ead9ba",
    other: "#e2cfab",
    stitch: "#cdb68c",
    block: "#8a6a55",
    top: "#a5836b",
    seam: "#5f4636",
  },
  dark: {
    cloth: "#3f3228",
    other: "#463829",
    stitch: "#5b4838",
    block: "#8d725f",
    top: "#a88c77",
    seam: "#5a4436",
  },
} as const satisfies Record<Theme, Record<string, string>>;

const svg = (content: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;

/** Rows of small V, like the front of something knitted. */
const knit = (id: string, stitch: string): string =>
  `<pattern id="${id}" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M.8.8 3 4 5.2.8" fill="none" stroke="${stitch}" stroke-width="1.3"/></pattern>`;

/** A light edge around a dark one, so that a figure stands out on every ground. */
const outlined = (shapes: string): string =>
  `<g stroke="#fff6e6" stroke-width="5">${shapes}</g><g stroke="${INK}" stroke-width="2">${shapes}</g>`;

export function drawHero(colour: HeroColour, pose: Pose = "standing"): string {
  const { wool, stitch } = WOOL[colour];
  const body = `<path fill="${wool}" d="M20 58c-2-12 3-18 12-18s14 6 12 18z"/>`;
  const head = `<circle cx="32" cy="31" r="12.5" fill="${SKIN}"/>`;
  const hat = `<path fill="${wool}" d="M18 28c0-11 6-17 14-17s14 6 14 17z"/>`;
  const bobble = `<circle cx="32" cy="9" r="5" fill="#fff1d6"/>`;
  const arms = {
    standing: `<path fill="none" stroke-width="5" d="M20 47l-5 6M44 47l5 6"/>`,
    attacking: `<path fill="none" d="M46 45 58 25M55.5 24l5 3"/>`,
    hurt: `<path fill="none" d="M20 46l-8-6M44 46l8-6"/>`,
  }[pose].replace(' stroke-width="5"', "");
  const eyes =
    pose === "hurt"
      ? `<path fill="none" stroke="${INK}" stroke-width="2" d="M24.5 31l4 4m0-4-4 4M35.5 31l4 4m0-4-4 4"/>`
      : `<g fill="${INK}"><circle cx="27" cy="33" r="2.2"/><circle cx="37" cy="33" r="2.2"/></g>`;
  const mouth = {
    standing: "M29 38q3 2.5 6 0",
    attacking: "M29 38h6",
    hurt: "M29 40q3-3 6 0",
  }[pose];
  return svg(
    `<defs>${knit("k", stitch)}</defs>` +
      outlined(body + arms + head + hat + bobble) +
      `<path fill="url(#k)" d="M20 58c-2-12 3-18 12-18s14 6 12 18zM18 28c0-11 6-17 14-17s14 6 14 17z"/>` +
      `<rect x="17" y="24" width="30" height="6" rx="3" fill="#fff1d6" stroke="${INK}" stroke-width="1.5"/>` +
      eyes +
      `<path fill="none" stroke="${INK}" stroke-width="1.8" d="${mouth}"/>`,
  );
}

export function drawMoth(pose: Pose = "standing"): string {
  const isAttacking = pose === "attacking";
  const wings = isAttacking
    ? `<path fill="#cdb9dd" d="M30 32C20 8 6 8 5 16s8 18 25 20zM34 32C44 8 58 8 59 16s-8 18-25 20z"/>`
    : `<path fill="#cdb9dd" d="M30 30C18 14 5 16 5 25s10 14 25 11zM34 30c12-16 25-14 25-5s-10 14-25 11z"/>`;
  const lower = `<path fill="#a78fc0" d="M30 35c-12 1-17 8-13 14s12 1 14-10zM34 35c12 1 17 8 13 14s-12 1-14-10z"/>`;
  const body = `<ellipse cx="32" cy="35" rx="5.5" ry="13" fill="#7a6393"/>`;
  const feelers = `<path fill="none" d="M30 23c-1-7-5-9-8-9M34 23c1-7 5-9 8-9"/>`;
  return svg(
    outlined(wings + lower + feelers + body) +
      `<g fill="#fff6e6" stroke="${INK}" stroke-width="1.5"><circle cx="16" cy="23" r="3.5"/><circle cx="48" cy="23" r="3.5"/></g>` +
      `<g fill="#fff6e6"><circle cx="29.5" cy="28" r="2.3"/><circle cx="34.5" cy="28" r="2.3"/></g>` +
      `<g fill="${INK}"><circle cx="29.8" cy="28.5" r="1.1"/><circle cx="34.2" cy="28.5" r="1.1"/></g>` +
      `<path fill="none" stroke="#fff6e6" stroke-width="1.5" d="${isAttacking ? "M29 33l1.5 2 1.5-2 1.5 2 1.5-2" : "M30 33.5q2 1.5 4 0"}"/>`,
  );
}

export function drawBeetle(pose: Pose = "standing"): string {
  const jaws =
    pose === "attacking"
      ? `<path fill="none" d="M26 13C20 8 21 3 26 2M38 13c6-5 5-10 0-11"/>`
      : `<path fill="none" d="M28 12c-3-3-3-6 0-8M36 12c3-3 3-6 0-8"/>`;
  const legs = `<path fill="none" d="M14 28 6 23M12 38H4M15 47l-7 6M50 28l8-5M52 38h8M49 47l7 6"/>`;
  const head = `<ellipse cx="32" cy="17" rx="10" ry="7" fill="#33505e"/>`;
  const shell = `<circle cx="32" cy="37" r="20" fill="#3f8f8a"/>`;
  return svg(
    outlined(jaws + legs + head + shell) +
      `<circle cx="32" cy="37" r="15.5" fill="none" stroke="#7cc9c0" stroke-width="2.5"/>` +
      `<g fill="${INK}"><circle cx="27" cy="32" r="3"/><circle cx="37" cy="32" r="3"/><circle cx="27" cy="42" r="3"/><circle cx="37" cy="42" r="3"/></g>` +
      `<path stroke="#fff1d6" stroke-width="1.8" d="M27 32l10 10M37 32 27 42"/>` +
      `<g fill="#fff6e6"><circle cx="28" cy="15.5" r="2.3"/><circle cx="36" cy="15.5" r="2.3"/></g>` +
      `<g fill="${INK}"><circle cx="28.3" cy="15" r="1.1"/><circle cx="35.7" cy="15" r="1.1"/></g>`,
  );
}

/** A piece of cloth. Neighbours have slightly different colours, so that the cells can be counted. */
export function drawGround(theme: Theme, isOther: boolean): string {
  const { cloth, other, stitch } = GROUND[theme];
  return svg(
    `<defs>${knit("g", stitch)}</defs><rect width="64" height="64" fill="${isOther ? other : cloth}"/>` +
      `<rect x="2" y="2" width="60" height="60" rx="6" fill="url(#g)" opacity=".45"/>`,
  );
}

/** A thick cushion that stands higher than the ground. */
export function drawWall(theme: Theme): string {
  const { block, top, seam } = GROUND[theme];
  return svg(
    `<defs>${knit("w", seam)}</defs>` +
      `<rect x="2" y="6" width="60" height="56" rx="9" fill="${block}" stroke="${INK}" stroke-width="2.5"/>` +
      `<rect x="2" y="3" width="60" height="44" rx="9" fill="${top}" stroke="${INK}" stroke-width="2.5"/>` +
      `<rect x="6" y="7" width="52" height="36" rx="6" fill="url(#w)" opacity=".7"/>` +
      `<rect x="7" y="8" width="50" height="34" rx="5" fill="none" stroke="#fff1d6" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/>`,
  );
}

/** A round rug where the hero came in. */
export function drawEntrance(theme: Theme): string {
  const { seam, stitch } = GROUND[theme];
  return svg(
    `<g fill="none" stroke-width="4"><circle cx="32" cy="32" r="22" stroke="${seam}" stroke-dasharray="7 4"/>` +
      `<circle cx="32" cy="32" r="14" stroke="${stitch}"/><circle cx="32" cy="32" r="6" stroke="${seam}"/></g>`,
  );
}

export function drawStairs(): string {
  const steps = [0, 1, 2, 3]
    .map(
      (step) =>
        `<rect x="${10 + step * 4}" y="${14 + step * 10}" width="${44 - step * 8}" height="8" rx="2" fill="${["#ffe3a3", "#e3bb6c", "#b58a45", "#7c5b2c"][step]}"/>`,
    )
    .join("");
  return svg(
    `<rect x="4" y="5" width="56" height="54" rx="8" fill="${INK}" stroke="#fff1d6" stroke-width="2.5"/>${steps}` +
      `<path fill="none" stroke="#fff6e6" stroke-width="6" d="M32 17v26M22 34l10 10 10-10"/>` +
      `<path fill="none" stroke="#a8324a" stroke-width="3.5" d="M32 17v26M22 34l10 10 10-10"/>`,
  );
}

export function drawChest(isOpen: boolean): string {
  const box = `<rect x="9" y="30" width="46" height="26" rx="4" fill="#b9793f"/>`;
  const lid = isOpen
    ? `<path fill="#8f5a2b" d="M11 24 14 8h36l3 16z"/>`
    : `<path fill="#d39250" d="M9 31c0-12 6-18 14-18h18c8 0 14 6 14 18z"/>`;
  const inside = isOpen
    ? `<path fill="${INK}" d="M11 24h42v9H11z"/><path stroke="${INK}" stroke-width="1.5" fill="none" d="M20 38h24M20 44h24" opacity=".5"/>`
    : `<g><circle cx="32" cy="34" r="7" fill="#f3c74f" stroke="${INK}" stroke-width="2"/><g fill="${INK}"><circle cx="30" cy="32" r="1.2"/><circle cx="34" cy="32" r="1.2"/><circle cx="30" cy="36" r="1.2"/><circle cx="34" cy="36" r="1.2"/></g></g>`;
  return svg(
    outlined(lid + box) +
      `<path fill="none" stroke="#fff1d6" stroke-width="1.5" stroke-dasharray="3 3" d="M12 52h40"/>${inside}`,
  );
}

/** Says beside a monster whether it acts in the next turn. */
export function drawSign(actsNext: boolean): string {
  return actsNext
    ? svg(
        `<circle cx="32" cy="32" r="27" fill="#c4312f" stroke="#fff6e6" stroke-width="6"/><path stroke="#fff6e6" stroke-width="9" d="M32 17v17M32 46v1"/>`,
      )
    : svg(
        `<circle cx="32" cy="32" r="27" fill="#54708a" stroke="#fff6e6" stroke-width="6"/><path fill="none" stroke="#fff6e6" stroke-width="7" d="M22 21h20L22 43h20"/>`,
      );
}

/** One health of a monster. */
export function drawHeart(isLeft: boolean): string {
  return svg(
    `<path fill="${isLeft ? "#d9405a" : "#3a2c24"}" stroke="#fff6e6" stroke-width="7" d="M32 56C10 40 6 28 10 19s17-9 22 2c5-11 18-11 22-2s0 21-22 37z"/>`,
  );
}
