import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createServer } from "vite";
let server, index, design, catalog, policy, anchors, types, app;
before(async () => {
  server = await createServer({
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true },
    cacheDir: "node_modules/.vite-phase11",
  });
  [index, design, catalog, policy, anchors, types, app] = await Promise.all(
    [
      "rating-identity-index",
      "ratings/design-catalog",
      "catalog",
      "rating-policy",
      "rating-anchors-design",
      "types",
      "application-ratings",
    ].map((n) => server.ssrLoadModule("/src/lib/" + n + ".ts")),
  );
});
after(async () => server?.close());
test("locked rating constructs contain exactly eleven distinct keys and nine anchors each", () => {
  assert.equal(types.DIMENSIONS.length, 7);
  assert.equal(types.VIBE_IDS.length, 6);
  assert.deepEqual(
    types.DIMENSIONS.filter((k) => types.VIBE_IDS.includes(k)),
    ["luck", "strategy"],
  );
  assert.equal(policy.RATING_KEYS.length, 11);
  assert.deepEqual(new Set(design.DESIGN_KEYS), new Set(policy.RATING_KEYS));
  for (const key of policy.RATING_KEYS) {
    const a = anchors.RATING_ANCHORS[key];
    assert.ok(a.definition.trim(), key);
    assert.deepEqual(
      Object.keys(a.anchors)
        .map(Number)
        .sort((a, b) => a - b),
      [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5],
      key,
    );
    assert.equal(new Set(Object.values(a.anchors)).size, 9, key);
  }
});
test("exact identity index preserves all existing profiles and rejects duplicate records", () => {
  const records = design.DESIGN_CATALOG;
  const lookup = index.buildRatingIdentityIndex(records);
  for (const game of catalog.AUTHORED_GAMES) {
    const expected = records.find(
      (r) => r.legacyId === game.bggId && r.expectedTitle === game.name,
    );
    assert.equal(lookup.get(game.bggId, game.name), expected);
    assert.equal(app.ratingRecord(game), expected);
  }
  const a = records[0];
  const duplicate = index.buildRatingIdentityIndex([a, { ...a, id: "duplicate" }]);
  assert.equal(duplicate.get(a.legacyId, a.expectedTitle), undefined);
  assert.equal(lookup.get(a.legacyId, a.expectedTitle.toLowerCase()), undefined);
  assert.equal(lookup.get("unknown", a.expectedTitle), undefined);
});
test("synthetic large catalog identity index retains exact matches without cross-title leakage", () => {
  const base = design.DESIGN_CATALOG[0];
  const rows = Array.from({ length: 200000 }, (_, i) => ({
    ...base,
    id: "synthetic:" + i,
    legacyId: String(i),
    expectedTitle: "Synthetic " + i,
  }));
  const lookup = index.buildRatingIdentityIndex(rows);
  for (let i = 0; i < rows.length; i += 7) {
    assert.equal(lookup.get(String(i), "Synthetic " + i), rows[i]);
    assert.equal(lookup.get(String(i), "Synthetic " + (i + 1)), undefined);
  }
});

test("malformed evidence and scope cannot be published as a valid rating", () => {
  const r = design.DESIGN_CATALOG[0];
  const a = r.ratings.luck;
  for (const url of [
    "https://",
    "https:// invalid",
    "http://example.org",
    "https://user:password@example.org",
  ]) {
    assert.ok(
      policy
        .assessmentBlockers({ ...a, sources: [{ url, observation: "Synthetic evidence" }] }, "beta")
        .includes("Missing source evidence"),
      url,
    );
  }
  const scope = { players: null, ageBand: null, edition: r.edition, mode: r.mode };
  for (const record of [
    { ...r, playerCounts: [] },
    { ...r, playerCounts: [0] },
    { ...r, playerCounts: [2, NaN] },
  ]) {
    assert.equal(policy.resolveRating(record, "luck", scope, "beta").value, null);
  }
});
test("malformed saved filters cannot crash or silently relax the recommendation engine", async () => {
  const scoring = await server.ssrLoadModule("/src/lib/scoring.ts");
  const vibes = await server.ssrLoadModule("/src/lib/vibes.ts");
  const ctx = {
    players: 2,
    ageBand: "8-10",
    maxTimeMin: 60,
    timeOver60: false,
    vibes: [],
    exactTraits: null,
  };
  const game = catalog.GAMES.find((g) => g.name === "Ticket to Ride");
  for (const bad of [
    { vibes: null },
    { vibes: "luck" },
    { exactTraits: [] },
    { ratingTargets: 4 },
    { ratingTargets: { luck: { kind: "exact", value: 3.2 } } },
  ]) {
    const filters = { ...ctx, ...bad };
    assert.equal(policy.selectedTargets(filters), null);
    assert.equal(
      scoring.runWizard(filters, { owned: [game.bggId] }, [], (g) => g, [game]).ownedCount,
      0,
    );
    assert.equal(scoring.discoverGames(filters, "", (g) => g, [game]).length, 0);
    assert.deepEqual(scoring.discoverAlternatives(filters), []);
  }
  for (const bad of [{ players: undefined }, { age: undefined }, { playtime: undefined }]) {
    assert.equal(vibes.passesHardConstraints({ ...game, ...bad }, ctx), false);
  }
  assert.equal(vibes.passesHardConstraints(game, { ...ctx, ageBand: "" }), false);
});

test("saved advanced results require confirmed premium entitlement", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const { canViewSavedResult, entitledWizard } = await server.ssrLoadModule("/src/lib/store.ts");
  const ctx = {
    players: 2,
    ageBand: null,
    maxTimeMin: 60,
    timeOver60: false,
    vibes: ["luck"],
    exactTraits: { luck: 2 },
  };
  const result = { appliedFilters: ctx };
  assert.equal(canViewSavedResult(result, false, true), false);
  assert.equal(canViewSavedResult(result, true, false), false);
  assert.equal(canViewSavedResult(result, true, true), true);
  assert.equal(
    canViewSavedResult({ appliedFilters: entitledWizard(ctx, false) }, true, false),
    true,
  );
  assert.equal(ctx.exactTraits.luck, 2);
});
test("Discover fallback uses the same soft gap ordering as Find and preserves hard limits", async () => {
  const scoring = await server.ssrLoadModule("/src/lib/scoring.ts");
  const vibes = await server.ssrLoadModule("/src/lib/vibes.ts");
  const ctx = {
    players: 2,
    ageBand: "8-10",
    maxTimeMin: 60,
    timeOver60: false,
    vibes: ["luck", "strategy", "dexterity", "family", "party", "board"],
    exactTraits: null,
  };
  const all = scoring.discoverGames({ ...ctx, vibes: [] });
  const strict = scoring.discoverGames(ctx);
  const owned = strict.map((g) => g.bggId);
  const alt = scoring.discoverAlternatives(ctx, "", 3, owned);
  assert.ok(alt.length > 0);
  assert.ok(alt.every((g) => !owned.includes(g.bggId) && vibes.passesHardConstraints(g, ctx)));
  const find = scoring.runWizard(ctx, { owned }, [], (g) => g, all);
  assert.deepEqual(
    alt.map((g) => g.bggId),
    find.unownedTop.map((g) => g.bggId),
  );
});

test("cached game detail explanations honor current entitlement and never recycle legacy copy", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const { savedGameMatch } = await server.ssrLoadModule("/src/lib/store.ts");
  const game = catalog.GAMES.find((g) => g.name === "Carcassonne");
  const ctx = {
    players: null,
    ageBand: null,
    maxTimeMin: null,
    timeOver60: false,
    vibes: [],
    exactTraits: { luck: 2.5 },
  };
  const card = { ...game, ratingContext: ctx, why: "Obsolete assertion" };
  const result = { appliedFilters: ctx, ownedTop: [card], unownedTop: [] };
  assert.equal(savedGameMatch(result, game.bggId, true, false), undefined);
  assert.equal(savedGameMatch(result, game.bggId, false, true), undefined);
  assert.equal(savedGameMatch(result, game.bggId, true, true), card);
  assert.equal(
    app.displayedMatchReason({ ...card, ratingContext: undefined }),
    app.ratingExplanation(game, { ...ctx, exactTraits: null }),
  );
  assert.equal(
    app.displayedMatchReason({ ...card, name: "Unknown edition", ratingContext: undefined }),
    "",
  );
});
test("similarity missing metadata is not mistaken for perfect age or time similarity", async () => {
  const similarity = await server.ssrLoadModule("/src/lib/game-similarity.ts");
  const game = catalog.GAMES.find((g) => g.name === "Carcassonne");
  const known = similarity.compareGameCharacteristics(game, game, undefined, () => 3);
  const unknown = similarity.compareGameCharacteristics(
    game,
    { ...game, age: undefined, playtime: undefined, players: undefined, mechanics: undefined },
    undefined,
    () => 3,
  );
  assert.equal(unknown.age, Infinity);
  assert.equal(unknown.time, Infinity);
  assert.equal(unknown.players, 0);
  assert.equal(unknown.mechanics, 0);
  assert.ok(similarity.compareSimilarity(known, unknown) < 0);
});

test("personal adjustments are identity-bound, account-isolated and do not mutate the shared rubric", async () => {
  const personal = await server.ssrLoadModule("/src/lib/personal-ratings.ts");
  const game = catalog.GAMES.find((g) => g.name === "Carcassonne");
  const other = catalog.GAMES.find((g) => g.name === "Catan");
  const baseline = {
    players: null,
    ageBand: null,
    maxTimeMin: null,
    timeOver60: false,
    vibes: [],
    exactTraits: null,
  };
  const before = app.gameRating(game, "strategy", baseline).value;
  const edited = personal.updatePersonalRatings(
    {},
    "alpha",
    game,
    { strategy: 1.5, social: 4, skill: 9, complexity: 3.2, party: 5 },
    true,
  );
  assert.deepEqual(personal.readPersonalRatings(edited, "alpha", game, true), {
    strategy: 1.5,
    social: 4,
  });
  for (const owner of ["beta", null])
    assert.deepEqual(personal.readPersonalRatings(edited, owner, game, true), {});
  assert.deepEqual(personal.readPersonalRatings(edited, "alpha", game, false), {});
  assert.deepEqual(personal.readPersonalRatings(edited, "alpha", other, true), {});
  assert.equal(
    personal.updatePersonalRatings(edited, "alpha", game, { strategy: 5 }, false),
    edited,
  );
  const restored = JSON.parse(JSON.stringify(edited));
  assert.deepEqual(personal.readPersonalRatings(restored, "alpha", game, true), {
    strategy: 1.5,
    social: 4,
  });
  assert.deepEqual(
    personal.readPersonalRatings(
      personal.updatePersonalRatings(restored, "alpha", game, {}, true),
      "alpha",
      game,
      true,
    ),
    {},
  );
  const ambiguous = catalog.AUTHORED_GAMES.find((g) => g.name === "Sleeping Queens");
  assert.equal(personal.personalRatingIdentity(ambiguous), null);
  assert.equal(personal.personalRatingIdentity({ ...game, name: "Unknown edition" }), null);
  assert.equal(app.gameRating(game, "strategy", baseline).value, before);
});
test("personal rating store rejects edits when entitlement is unknown or free", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const { useAppStore } = await server.ssrLoadModule("/src/lib/store.ts");
  const game = catalog.GAMES.find((g) => g.name === "Carcassonne");
  const previous = useAppStore.getState();
  try {
    useAppStore.setState({
      personalRatings: {},
      vaultOwnerId: "alpha",
      entitlementReady: false,
      isPremium: true,
    });
    assert.equal(useAppStore.getState().savePersonalRatings(game, { luck: 4 }), false);
    useAppStore.setState({ entitlementReady: true, isPremium: false });
    assert.equal(useAppStore.getState().savePersonalRatings(game, { luck: 4 }), false);
    useAppStore.setState({ isPremium: true });
    assert.equal(useAppStore.getState().savePersonalRatings(game, { luck: 4 }), true);
    const personal = await server.ssrLoadModule("/src/lib/personal-ratings.ts");
    assert.deepEqual(
      personal.readPersonalRatings(useAppStore.getState().personalRatings, "alpha", game, true),
      { luck: 4 },
    );
    assert.deepEqual(
      personal.readPersonalRatings(useAppStore.getState().personalRatings, "beta", game, true),
      {},
    );
  } finally {
    useAppStore.setState(previous);
  }
});
