export function matchesSearch(
  search: string,
  ...values: Array<string | null | undefined>
): boolean {
  const query = search.trim().toLowerCase();

  return !query || values.some((value) => value?.toLowerCase().includes(query));
}
