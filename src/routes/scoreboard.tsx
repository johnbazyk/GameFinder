import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { PlayerRoster } from "@/components/score-sheet";
import { getGame } from "@/lib/scoring";
import { getScoreCard, resolveWinners } from "@/lib/scorecards";
import { useAppStore } from "@/lib/store";
import { filterScoreSessions, lineupKey, standingsFor } from "@/lib/standings";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listMyGroups, type GroupRow } from "@/lib/social";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PremiumGate } from "@/components/premium-gate";

export const Route = createFileRoute("/scoreboard")({ component: ScoreboardPage });

function ScoreboardPage() {
  return (
    <PremiumGate>
      <ScoreboardContent />
    </PremiumGate>
  );
}

function ScoreboardContent() {
  const players = useAppStore((s) => s.tablePlayers);
  const sessions = useAppStore((s) => s.scoreSessions);

  const owner = useAppStore((s) => s.vaultOwnerId);
  const { user } = useCurrentUserState();
  const [gameId, setGameId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [lineup, setLineup] = useState("");
  const [groups, setGroups] = useState<GroupRow[]>([]);
  useEffect(() => {
    setGameId("");
    setGroupId("");
    setLineup("");
    setGroups([]);
    if (!user?.id) return;
    let active = true;
    void listMyGroups()
      .then((rows) => {
        if (active && useAppStore.getState().vaultOwnerId === owner) setGroups(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [owner, user?.id]);
  const games = useMemo(
    () =>
      [...new Set(sessions.map((s) => s.bggId))]
        .map((id) => ({ id, name: getGame(id)?.name ?? "Unknown game" }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [sessions],
  );
  const circles = useMemo(
    () =>
      [...new Set(sessions.flatMap((s) => (s.groupId ? [s.groupId] : [])))]
        .map((id, i) => ({
          id,
          name: groups.find((g) => g.id === id)?.name ?? `Saved circle ${i + 1}`,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [sessions, groups],
  );
  const activeGame = games.some((g) => g.id === gameId) ? gameId : "";
  const activeGroup = circles.some((g) => g.id === groupId) ? groupId : "";
  const scope = useMemo(
    () => filterScoreSessions(sessions, { gameId: activeGame, groupId: activeGroup }),
    [sessions, activeGame, activeGroup],
  );
  const lineups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const session of scope) {
      const key = lineupKey(session.playerIds);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts]
      .map(([key, count]) => ({
        key,
        count,
        name: (JSON.parse(key) as string[])
          .map((id) => players.find((p) => p.id === id)?.name ?? "Former player")
          .sort((a, b) => a.localeCompare(b))
          .join(", "),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [scope, players]);
  const activeLineup = lineups.some((l) => l.key === lineup) ? lineup : "";
  const filter = { gameId: activeGame, groupId: activeGroup, lineup: activeLineup };
  const filtered = filterScoreSessions(sessions, filter);
  const ranked = standingsFor(players, filtered, (id) => {
    const g = getGame(id);
    return g ? getScoreCard(g) : null;
  });
  const title =
    activeGroup || activeLineup
      ? "Circle standings"
      : activeGame
        ? `${games.find((g) => g.id === activeGame)?.name} standings`
        : "Lifetime standings";

  return (
    <div className="pb-10">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-fox">
        Scores &amp; Win History
      </p>
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Saved scores and wins on this device. Shared family tables are in{" "}
        <Link to="/circle" className="font-semibold text-sky">
          Tables
        </Link>
        .
      </p>

      <section
        aria-label="Standings filters"
        className="mt-5 space-y-3 rounded-card bg-card p-4 shadow-card"
      >
        <label className="block text-sm font-semibold">
          Game
          <select
            aria-label="Game"
            className="mt-1 min-h-11 w-full rounded-button bg-background px-3 ring-1 ring-border"
            value={activeGame}
            onChange={(e) => {
              setGameId(e.target.value);
              setLineup("");
            }}
          >
            <option value="">All games</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Circle
          <select
            aria-label="Circle"
            className="mt-1 min-h-11 w-full rounded-button bg-background px-3 ring-1 ring-border"
            value={activeGroup}
            onChange={(e) => {
              setGroupId(e.target.value);
              setLineup("");
            }}
          >
            <option value="">All circles and independent games</option>
            {circles.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Exact players
          <select
            aria-label="Exact players"
            className="mt-1 min-h-11 w-full rounded-button bg-background px-3 ring-1 ring-border"
            value={activeLineup}
            onChange={(e) => setLineup(e.target.value)}
          >
            <option value="">Any player combination</option>
            {lineups.map((l) => (
              <option key={l.key} value={l.key}>
                {l.name} ({l.count} games)
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {filtered.length} recorded {filtered.length === 1 ? "game" : "games"}
          </p>
          {(activeGame || activeGroup || activeLineup) && (
            <Button
              variant="ghost"
              onClick={() => {
                setGameId("");
                setGroupId("");
                setLineup("");
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      </section>
      {ranked.length === 0 ? (
        <p className="mt-6 rounded-card bg-card p-4 text-sm text-muted-foreground shadow-card">
          {sessions.length
            ? "No recorded scores match these selections."
            : "Add the people you play with, then open a game's scorecard after the last round."}
        </p>
      ) : (
        <ol className="mt-6 divide-y divide-border rounded-card bg-card shadow-card">
          {ranked.map((row) => {
            const rank = ranked.findIndex((r) => r.wins === row.wins && r.games === row.games) + 1;
            return (
              <li key={row.player.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={cn(
                    "grid size-8 place-items-center rounded-full text-sm font-bold",
                    rank === 1 && row.wins > 0 ? "bg-fox text-cream" : "bg-muted",
                  )}
                >
                  {rank}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg" style={{ color: row.player.color }}>
                    {row.player.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.games} play{row.games === 1 ? "" : "s"}
                    {" · "}
                    {Math.round(row.winRate * 100)}% win rate
                    {row.coopWins ? ` · ${row.coopWins} co-op wins` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="flex items-center justify-end gap-1 font-display text-2xl tabular-nums">
                    {row.wins === ranked[0].wins && row.wins > 0 ? (
                      <Trophy className="size-4 text-fox" />
                    ) : null}
                    {row.wins}
                  </p>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">wins</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-8">
        <PlayerRoster />
      </div>

      {filtered.length ? (
        <section className="mt-8">
          <h2 className="font-display text-xl">Recent games</h2>
          <ul className="mt-2 divide-y divide-border rounded-card bg-card shadow-card">
            {filtered.slice(0, 12).map((s) => {
              const g = getGame(s.bggId);
              const def = g ? getScoreCard(g) : null;
              const winners = def ? resolveWinners(def, s) : [];
              const names = winners
                .map((id) => players.find((p) => p.id === id)?.name)
                .filter(Boolean)
                .join(", ");
              return (
                <li key={s.id} className="px-4 py-3 text-sm">
                  <Link to="/game/$id/score" params={{ id: s.bggId }} className="font-semibold">
                    {g?.name ?? s.bggId}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {s.draw
                      ? "Draw"
                      : def?.kind === "coop" && s.coopWon === false
                        ? "Co-op loss"
                        : names || "Logged"}{" "}
                    · {new Date(s.at).toLocaleDateString()}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
