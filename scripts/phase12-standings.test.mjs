import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createServer } from "vite";
let server, standings, cards, store;
before(async () => {
  server = await createServer({
    root: new URL("..", import.meta.url).pathname,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  standings = await server.ssrLoadModule("/src/lib/standings.ts");
  cards = await server.ssrLoadModule("/src/lib/scorecards.ts");
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  ({ useAppStore: store } = await server.ssrLoadModule("/src/lib/store.ts"));
});
after(async () => await server?.close());
const players = ["Lane", "Tim", "Alex", "Sam", "Guest"].map((name, i) => ({
  id: String(i),
  name,
  color: "#000",
  createdAt: 0,
}));
const four = ["0", "1", "2", "3"];
const card = { kind: "result", summary: "Result", fields: [] };
const cardFor = () => card;
function session(id, bggId, ids, winner, groupId, draw = false) {
  return {
    id,
    bggId,
    playerIds: ids,
    scores: ids.map((playerId) => ({ playerId, values: {}, won: playerId === winner })),
    at: 0,
    shared: {},
    groupId,
    draw,
  };
}
test("lifetime, title, named circle and exact lineup derive from a single score history", () => {
  const history = [
    ...Array.from({ length: 12 }, (_, i) =>
      session(
        "c" + i,
        "13",
        i % 2 ? [...four].reverse() : four,
        i < 4 ? "0" : i < 9 ? "1" : i < 11 ? "2" : "3",
        "friends",
      ),
    ),
    session("extra", "13", ["0", "1", "2", "4"], "0", "friends"),
    session("family", "13", four, "0", "family"),
    session("different", "3931", ["0", "1"], "1", "friends"),
    session("draw", "13", four, undefined, "friends", true),
  ];
  const rank = (filter) => standings.standingsFor(players, history, cardFor, filter);
  assert.deepEqual(
    rank({ gameId: "13", groupId: "friends", lineup: standings.lineupKey(four) }).map((r) => [
      r.player.name,
      r.wins,
      r.games,
    ]),
    [
      ["Tim", 5, 13],
      ["Lane", 4, 13],
      ["Alex", 2, 13],
      ["Sam", 1, 13],
    ],
  );
  assert.equal(rank({ gameId: "13" }).find((r) => r.player.id === "0").wins, 6);
  assert.equal(rank({}).find((r) => r.player.id === "1").wins, 6);
  assert.equal(rank({ groupId: "friends" }).find((r) => r.player.id === "0").wins, 5);
  assert.equal(
    rank({ lineup: standings.lineupKey(four) }).find((r) => r.player.id === "0").wins,
    5,
  );
  assert.equal(standings.lineupKey(four), standings.lineupKey([...four].reverse()));
  assert.equal(standings.filterScoreSessions([...history, history[0]], {}).length, history.length);
  assert.deepEqual(rank({ gameId: "unknown" }), []);
});
test("real Catan scoring produces the exact four-player leaderboard", () => {
  const def = cards.getScoreCard({ bggId: "13", name: "Catan" });
  assert.equal(def.kind, "race");
  const history = Array.from({ length: 12 }, (_, i) => {
    const winner = i < 4 ? "0" : i < 9 ? "1" : i < 11 ? "2" : "3";
    return {
      ...session("real" + i, "13", four, winner, "friends"),
      scores: four.map((playerId) => ({
        playerId,
        values: { settlements: playerId === winner ? 4 : 2, cities: 0, road: 0, army: 0, vpcards: playerId === winner ? 6 : 0 },
      })),
    };
  });
  assert.deepEqual(
    standings.standingsFor(players, history, () => def, { gameId: "13", lineup: standings.lineupKey(four) }).map((r) => [r.player.name, r.wins]),
    [["Tim", 5], ["Lane", 4], ["Alex", 2], ["Sam", 1]],
  );
});
test("team wins and cooperative outcomes retain their existing winner semantics", () => {
  const history = [
    {
      ...session("team", "team", four, undefined),
      winningTeam: "red",
      scores: four.map((id, i) => ({ playerId: id, values: {}, team: i < 2 ? "red" : "blue" })),
    },
    { ...session("coop", "coop", four, undefined), coopWon: true },
  ];
  const rank = standings.standingsFor(players, history, (id) =>
    id === "team"
      ? { kind: "team", summary: "", fields: [] }
      : { kind: "coop", summary: "", fields: [] },
  );
  assert.equal(rank.find((r) => r.player.id === "0").wins, 2);
  assert.equal(rank.find((r) => r.player.id === "2").wins, 1);
  assert.equal(rank.find((r) => r.player.id === "2").coopWins, 1);
});
test("new score safeguards reject incomplete entries, preserve history and retain over 400 sessions", () => {
  const game = { players: { min: 2, max: 4 } };
  const draft = { scores: four.map((playerId) => ({ playerId, values: {} })), shared: {} };
  assert.ok(
    cards.scoreDraftError(
      { kind: "points", summary: "", fields: [{ id: "total", label: "Score" }] },
      game,
      draft,
    ),
  );
  assert.equal(
    cards.scoreDraftError(
      { kind: "points", summary: "", fields: [{ id: "total", label: "Score" }] },
      game,
      { ...draft, scores: draft.scores.map((s) => ({ ...s, values: { total: 0 } })) },
    ),
    null,
  );
  assert.ok(cards.scoreDraftError({ kind: "coop", summary: "", fields: [] }, game, draft));
  assert.ok(cards.scoreDraftError(card, game, draft));
  const history = Array.from({ length: 400 }, (_, i) =>
    session("old" + i, "3931", ["0", "1"], "0"),
  );
  store.setState({ tablePlayers: players, scoreSessions: history });
  const { id, at, ...entry } = history[0];
  store.getState().saveSession(entry);
  assert.equal(store.getState().scoreSessions.length, 401);
  store.getState().removePlayer("0");
  assert.ok(store.getState().tablePlayers.some((p) => p.id === "0"));
  store.getState().removePlayer("4");
  assert.ok(!store.getState().tablePlayers.some((p) => p.id === "4"));
});
