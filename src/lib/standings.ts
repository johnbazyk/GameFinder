import type { ScoreSession, TablePlayer } from "./types";
import { resolveWinners, type ScoreCardDef } from "./scorecards";

export type StandingsFilter = { gameId?: string; groupId?: string; lineup?: string };

/** Stable identity based on the actual participants, not seating order or display names. */
export function lineupKey(ids: readonly string[]) {
  return JSON.stringify([...new Set(ids)].sort());
}

/** Each saved session contributes once to each applicable view. */
export function filterScoreSessions(
  sessions: readonly ScoreSession[],
  filter: StandingsFilter = {},
) {
  const seen = new Set<string>();
  return sessions.filter((session) => {
    if (seen.has(session.id)) return false;
    seen.add(session.id);
    return (
      (!filter.gameId || session.bggId === filter.gameId) &&
      (!filter.groupId || session.groupId === filter.groupId) &&
      (!filter.lineup || lineupKey(session.playerIds) === filter.lineup)
    );
  });
}

export function standingsFor(
  players: readonly TablePlayer[],
  sessions: readonly ScoreSession[],
  cardFor: (id: string) => ScoreCardDef | null,
  filter: StandingsFilter = {},
) {
  const matches = filterScoreSessions(sessions, filter);
  const stats = new Map(
    players.map((player) => [player.id, { player, wins: 0, games: 0, coopWins: 0 }]),
  );
  for (const session of matches) {
    const def = cardFor(session.bggId);
    const winners = new Set(def ? resolveWinners(def, session) : []);
    for (const id of new Set(session.playerIds)) {
      const row = stats.get(id);
      if (!row) continue;
      row.games++;
      if (winners.has(id)) {
        row.wins++;
        if (def?.kind === "coop") row.coopWins++;
      }
    }
  }
  return [...stats.values()]
    .filter((row) => row.games > 0)
    .map((row) => ({ ...row, winRate: row.wins / row.games }))
    .sort(
      (a, b) =>
        b.wins - a.wins ||
        b.games - a.games ||
        a.player.name.localeCompare(b.player.name) ||
        a.player.id.localeCompare(b.player.id),
    );
}
