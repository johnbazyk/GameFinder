import { taskPercent, type TaskProgress } from "@/lib/task-progress";
import { FoxAvatar, type FoxMood } from "./fox-avatar";

/** A genuine busy state, never a timed animation pretending to be progress. */
export function FinnProcessing({
  title,
  detail,
  mood = "sniffing",
  progress,
}: {
  title: string;
  detail?: string;
  mood?: FoxMood;
  progress?: TaskProgress;
}) {
  const percent = taskPercent(progress);
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-3 px-4 py-6 text-center"
    >
      <FoxAvatar mood={mood} size="lg" />
      <p className="font-display text-xl">{title}</p>
      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
      <div
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={
          percent === undefined
            ? "Working"
            : `${progress!.completed} of ${progress!.total} steps processed`
        }
        className="h-2 w-full max-w-56 overflow-hidden rounded-full bg-muted"
      >
        {percent === undefined ? (
          <div className="h-full w-1/3 rounded-full bg-fox motion-safe:animate-pulse" />
        ) : (
          <div
            className="h-full rounded-full bg-fox motion-safe:transition-[width]"
            style={{ width: `${percent}%` }}
          />
        )}
      </div>
      {percent !== undefined && (
        <p className="text-xs text-muted-foreground tabular-nums">
          {progress!.completed} of {progress!.total} steps processed
        </p>
      )}
    </div>
  );
}
