import { ratingRecord } from "./application-ratings";
import { DIMENSIONS, type Dimension, type Game } from "./types";
import { STANDARD_VERSION, validRating } from "./rating-policy";
import { CATALOG_EXTERNAL_ID_CONFLICTS } from "./catalog";
import { accountVaultKey, type VaultOwner } from "./account-vault";

export type PersonalRatings = Partial<Record<Dimension, number>>;
export type PersonalRatingArchive = Record<string, Record<string, PersonalRatings>>;
const conflicts = new Set(CATALOG_EXTERNAL_ID_CONFLICTS.map((c) => c.externalId));

export function personalRatingIdentity(game: Game): string | null {
  const record = ratingRecord(game);
  if (
    !record ||
    record.version !== STANDARD_VERSION ||
    record.scope !== "design-baseline" ||
    conflicts.has(game.bggId)
  )
    return null;
  return JSON.stringify([record.version, record.id, record.edition, record.mode]);
}
export function cleanPersonalRatings(value: unknown): PersonalRatings {
  const clean: PersonalRatings = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return clean;
  for (const k of DIMENSIONS) {
    const score = (value as Record<string, unknown>)[k];
    if (validRating(score)) clean[k] = score;
  }
  return clean;
}
export function readPersonalRatings(
  archive: PersonalRatingArchive,
  owner: VaultOwner,
  game: Game,
  allowed: boolean,
): PersonalRatings {
  const key = personalRatingIdentity(game);
  return allowed && key ? cleanPersonalRatings(archive?.[accountVaultKey(owner)]?.[key]) : {};
}
export function updatePersonalRatings(
  archive: PersonalRatingArchive,
  owner: VaultOwner,
  game: Game,
  values: unknown,
  allowed: boolean,
): PersonalRatingArchive {
  const key = personalRatingIdentity(game);
  if (!allowed || !key) return archive;
  const ownerKey = accountVaultKey(owner);
  const entries = { ...archive[ownerKey] };
  const clean = cleanPersonalRatings(values);
  if (Object.keys(clean).length) entries[key] = clean;
  else delete entries[key];
  return { ...archive, [ownerKey]: entries };
}
