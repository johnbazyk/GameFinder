import type { RatingRecord } from "./rating-policy";

/** Exact ID and title binding. Duplicate identities fail closed, never first-wins.
 * Construct once per catalog snapshot; lookups do not scan the whole catalog.
 */
export function buildRatingIdentityIndex(records: readonly RatingRecord[]) {
  const byId = new Map<string, Map<string, RatingRecord | null>>();
  for (const record of records) {
    if (!record.legacyId.trim() || !record.expectedTitle.trim()) continue;
    let titles = byId.get(record.legacyId);
    if (!titles) {
      titles = new Map();
      byId.set(record.legacyId, titles);
    }
    titles.set(record.expectedTitle, titles.has(record.expectedTitle) ? null : record);
  }
  return {
    get(id: string, title: string): RatingRecord | undefined {
      return byId.get(id)?.get(title) ?? undefined;
    },
  };
}
