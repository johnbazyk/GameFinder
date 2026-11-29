/** Completed work units, never estimated duration. Unknown totals are indeterminate. */
export type TaskProgress = { completed: number; total: number; detail?: string };
export function taskPercent(progress?: TaskProgress): number | undefined {
  if (
    !progress ||
    !Number.isFinite(progress.completed) ||
    !Number.isFinite(progress.total) ||
    progress.total <= 0 ||
    progress.completed < 0 ||
    progress.completed > progress.total
  )
    return undefined;
  return Math.floor((100 * progress.completed) / progress.total);
}
