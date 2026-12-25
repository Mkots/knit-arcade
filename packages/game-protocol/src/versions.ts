/** The highest version that every list contains. */
export function negotiateVersion(
  first: readonly number[],
  ...others: readonly (readonly number[])[]
): number | undefined {
  const common = first.filter((version) => others.every((list) => list.includes(version)));
  return common.length === 0 ? undefined : Math.max(...common);
}
