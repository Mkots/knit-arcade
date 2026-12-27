const SECOND_PERCENT = 30;
const THIRD_PERCENT = 20;

/** The beads of the first, the second and the third place. The first one gets whatever the others leave. */
// [impl:tournaments/fr-014#1]
export function dividePool(pool: number): [first: number, second: number, third: number] {
  const second = Math.floor((pool * SECOND_PERCENT) / 100);
  const third = Math.floor((pool * THIRD_PERCENT) / 100);
  return [pool - second - third, second, third];
}
