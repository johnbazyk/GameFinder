import type { Game, ScoredGame, VibeId, WizardContext } from "./types";
import { DESIGN_CATALOG } from "./ratings/design-catalog";
import { buildRatingIdentityIndex } from "./rating-identity-index";

import {
  APPLICATION_RATING_MODE,
  matchesRatings,
  matchesTarget,
  resolveRating,
  seededOrder,
  selectedTargets,
  type RatingKey,
  type RatingMode,
  type RatingContext,
} from "./rating-policy";

const ratingIndex = buildRatingIdentityIndex(DESIGN_CATALOG);
export function ratingMode(ctx?: WizardContext): RatingMode {
  // Old saved searches must not silently restore legacy formula ratings.
  return ctx?.ratingMode === "reviewed" ? "reviewed" : APPLICATION_RATING_MODE;
}
export function ratingRecord(game: Game) {
  return ratingIndex.get(game.bggId, game.name);
}
export function ratingScope(game: Game, ctx: WizardContext): RatingContext {
  const record = ratingRecord(game);
  return {
    players: ctx.players,
    ageBand: ctx.ageBand,
    edition: ctx.ratingEdition ?? record?.edition ?? "",
    mode: ctx.ratingPlayMode ?? "Standard",
  };
}
export function gameRating(game: Game, key: RatingKey, ctx: WizardContext) {
  return resolveRating(ratingRecord(game), key, ratingScope(game, ctx), ratingMode(ctx));
}
export function gameMatchesRatings(game: Game, ctx: WizardContext) {
  return (
    ratingMode(ctx) === "legacy" ||
    matchesRatings(ratingRecord(game), ctx, ratingScope(game, ctx), ratingMode(ctx))
  );
}
export function compareRatedGames(a: Game, b: Game, ctx: WizardContext) {
  // Best-count provenance is not reviewed; use seeded variety until it is.
  const seed = ctx.ratingSeed ?? "rating-beta-session";
  return seededOrder(a.bggId, seed) - seededOrder(b.bggId, seed) || a.bggId.localeCompare(b.bggId);
}
export function ratingExplanation(game: Game, ctx: WizardContext): string {
  const record = ratingRecord(game);
  const targets = selectedTargets(ctx);
  if (!record?.matchReasons || !targets) return "";
  const scope = ratingScope(game, ctx);
  const mode = ratingMode(ctx);
  let firstAvailable = "";
  let selectedMechanic = "";
  for (const [key, reason] of Object.entries(record.matchReasons)) {
    const vibe = key as VibeId;
    const rating = resolveRating(record, vibe, scope, mode);
    if (rating.value === null || !reason) continue;
    firstAvailable ||= reason;
    const target = targets[vibe];
    if (!target) continue;
    if (matchesTarget(rating.value, target)) return reason;
    // Even on a closest match, describe the actual mechanic without claiming a full fit.
    selectedMechanic ||= reason;
  }
  return selectedMechanic || firstAvailable;
}

// Saved Find results can contain older copy. Resolve it from the original search on display.
export function displayedMatchReason(game: ScoredGame): string {
  // Never reuse obsolete legacy copy as if it were current evidence.
  return ratingExplanation(
    game,
    game.ratingContext ?? {
      players: null,
      ageBand: null,
      maxTimeMin: null,
      timeOver60: false,
      vibes: [],
      exactTraits: null,
    },
  );
}

/** Describe the soft preferences that did not qualify, separately from the mechanic explanation. */
export function unmetVibeLabels(
  game: Game,
  ctx: WizardContext,
): { below: VibeId[]; unknown: VibeId[] } {
  const below: VibeId[] = [],
    unknown: VibeId[] = [];
  for (const vibe of new Set(selectedTargets(ctx) ? ctx.vibes : [])) {
    if (ctx.exactTraits?.[vibe] !== undefined || ctx.ratingTargets?.[vibe] !== undefined) continue;
    const value = gameRating(game, vibe, ctx).value;
    if (value === null) unknown.push(vibe);
    else if (value < 3) below.push(vibe);
  }
  return { below, unknown };
}

/** Ordinary preferences only. Advanced targets are checked separately and never relaxed. */
export function softPreferenceGap(game: Game, ctx: WizardContext): number | null {
  if (!selectedTargets(ctx)) return null;
  const ordinary = [...new Set(ctx.vibes)].filter(
    (v) => ctx.ratingTargets?.[v] === undefined && ctx.exactTraits?.[v] === undefined,
  );
  let gap = 0;
  for (const vibe of ordinary) {
    const value = gameRating(game, vibe, ctx).value;
    if (value === null && ratingMode(ctx) === "reviewed") return null;
    gap += value === null ? 1 + 2 * ordinary.length : Math.max(0, 3 - value);
  }
  return gap;
}
