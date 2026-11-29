import type { VaultArchives, VaultOwner } from "./account-vault";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  FeedbackType,
  Game,
  PlayLog,
  ScoreSession,
  TablePlayer,
  VibeWeights,
  WizardContext,
  WizardResult,
} from "./types";
import { FREE_VAULT_LIMIT, PLAYER_COLORS } from "./types";
import { DEFAULT_USER_WEIGHTS } from "./vibes";
import { applyFeedbackDelta, getGame, runWizard } from "./scoring";
import { normalizeVault, toggleUnownedWishlist } from "./vault-policy";
import { createCustomCatalogGame, type CatalogGameRecord } from "./catalog-foundation";
import {
  updatePersonalRatings,
  type PersonalRatingArchive,
  type PersonalRatings,
} from "./personal-ratings";
import { DEFAULT_PIECE_COLOR, normalizePieceColor } from "./piece-color";

/** Advanced targets are effective only while the current plan permits them. */
export function entitledWizard(context: WizardContext, premium: boolean): WizardContext {
  if (premium) return context;
  const { ratingTargets: _ratingTargets, ...standard } = context;
  return { ...standard, exactTraits: null };
}

/** Cached premium results are unavailable until current entitlement is known and permits them. */
export function hasAdvancedTargets(ctx: WizardContext): boolean {
  return (
    Object.keys(ctx.exactTraits ?? {}).length > 0 || Object.keys(ctx.ratingTargets ?? {}).length > 0
  );
}
export function canViewSavedResult(
  result: WizardResult | null,
  ready: boolean,
  premium: boolean,
): boolean {
  return !!result && (!hasAdvancedTargets(result.appliedFilters) || (ready && premium));
}

/** Same entitlement boundary for results and contextual detail cards. */
export function savedGameMatch(
  result: WizardResult | null,
  id: string,
  ready: boolean,
  premium: boolean,
) {
  if (!result || !canViewSavedResult(result, ready, premium)) return undefined;
  return [...result.ownedTop, ...result.unownedTop].find((game) => game.bggId === id);
}

export const DEFAULT_WIZARD: WizardContext = {
  players: 4,
  ageBand: null,
  maxTimeMin: 30,
  timeOver60: false,
  vibes: [],
  exactTraits: null,
};

export const DEFAULT_DISCOVER: WizardContext = {
  ...DEFAULT_WIZARD,
  players: null,
  maxTimeMin: null,
};
type BrowseState = {
  discoverQuery: string;
  discoverFilters: WizardContext;
  discoverAll: boolean;
  vaultTab: "owned" | "wish";
  vaultQueries: { owned: string; wish: string };
};
export const EMPTY_BROWSE: BrowseState = {
  discoverQuery: "",
  discoverFilters: DEFAULT_DISCOVER,
  discoverAll: false,
  vaultTab: "owned",
  vaultQueries: { owned: "", wish: "" },
};

type AppState = BrowseState & {
  wizard: WizardContext;
  setWizard: (patch: Partial<WizardContext>) => void;
  resetWizard: () => void;

  lastResults: WizardResult | null;
  setResults: (r: WizardResult | null) => void;
  shownIds: string[];
  sniffAgain: () => WizardResult | null;
  startOver: () => void;

  owned: string[];
  wishlist: string[];
  vaultOwnerId: VaultOwner;
  vaultArchives: VaultArchives;
  vaultBaselines: VaultArchives;
  accountHistory: Record<
    string,
    Pick<
      AppState,
      "plays" | "scoreSessions" | "tablePlayers" | "lastPlayerIds" | "vibeWeights" | "customGames"
    >
  >;
  customGames: CatalogGameRecord[];
  customGamesOwnerId: string | null | "unattributed";
  unattributedCustomGames: CatalogGameRecord[];
  addCustomGame: (title: string) => CatalogGameRecord;
  addOwned: (id: string) => "ok" | "exists" | "limit";
  removeOwned: (id: string) => void;
  toggleWishlist: (id: string) => void;

  plays: PlayLog[];
  logPlay: (entry: Omit<PlayLog, "id" | "at">) => void;

  tablePlayers: TablePlayer[];
  addPlayer: (name: string) => "ok" | "empty" | "dup" | "limit";
  ensurePlayer: (person: { id?: string; name: string; color?: string }) => string | null;
  renamePlayer: (id: string, name: string) => "ok" | "empty" | "dup";
  removePlayer: (id: string) => void;

  scoreSessions: ScoreSession[];
  saveSession: (session: Omit<ScoreSession, "id" | "at">) => ScoreSession;
  deleteSession: (id: string) => void;
  lastPlayerIds: string[];
  setLastPlayerIds: (ids: string[]) => void;

  personalRatings: PersonalRatingArchive;
  savePersonalRatings: (game: Game, values: PersonalRatings) => boolean;
  vibeWeights: VibeWeights;
  giveFeedback: (bggId: string, type: FeedbackType) => void;

  theme: "light" | "dark";
  toggleTheme: () => void;
  haptics: boolean;
  setHaptics: (v: boolean) => void;

  pendingPlayPrompt: { bggId: string; name: string } | null;
  dismissPlayPrompt: () => void;

  isPremium: boolean;
  entitlementReady: boolean;
  adEntitlement: "unknown" | "free" | "premium";
  lastSurpriseId: string | null;
  setLastSurprise: (id: string | null) => void;

  upgradePrompt: string | null;
  setUpgradePrompt: (v: string | null) => void;

  recPool: { groupId: string; groupName: string; ids: string[] } | null;
  setRecPool: (v: { groupId: string; groupName: string; ids: string[] } | null) => void;

  pieceColor: string;
  setPieceColor: (hex: string) => void;
};

function haptic(enabled: boolean) {
  if (!enabled) return;
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(12);
  }
}

function nid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...EMPTY_BROWSE,
      wizard: { ...DEFAULT_WIZARD },
      setWizard: (patch) => {
        haptic(get().haptics);
        set({ wizard: { ...get().wizard, ...patch } });
      },
      resetWizard: () => set({ wizard: { ...DEFAULT_WIZARD }, shownIds: [], lastResults: null }),

      lastResults: null,
      shownIds: [],
      setResults: (r) => {
        const top = r?.ownedTop[0] ?? r?.unownedTop[0];
        const shown = r ? [...r.ownedTop, ...r.unownedTop].map((g) => g.bggId) : [];
        set({
          lastResults: r,
          shownIds: r ? Array.from(new Set([...get().shownIds, ...shown])) : [],
          pendingPlayPrompt: top ? { bggId: top.bggId, name: top.name } : get().pendingPlayPrompt,
        });
      },
      sniffAgain: () => {
        const {
          wizard,
          lastResults,
          owned,
          wishlist,
          plays,
          vibeWeights,
          shownIds,
          recPool,
          isPremium,
        } = get();
        const result = runWizard(
          entitledWizard(lastResults?.appliedFilters ?? wizard, isPremium),
          {
            owned: recPool ? recPool.ids : owned,
            wishlist,
            plays,
            vibeWeights,
          },
          shownIds,
        );
        get().setResults(result);
        return result;
      },
      startOver: () => {
        set({
          wizard: { ...DEFAULT_WIZARD },
          lastResults: null,
          shownIds: [],
          recPool: null,
        });
      },

      owned: [],
      wishlist: [],
      vaultOwnerId: null,
      vaultArchives: {},
      vaultBaselines: {},
      accountHistory: {},
      personalRatings: {},
      savePersonalRatings: (game, values) => {
        const state = get();
        const next = updatePersonalRatings(
          state.personalRatings,
          state.vaultOwnerId,
          game,
          values,
          state.entitlementReady && state.isPremium,
        );
        if (next === state.personalRatings) return false;
        set({ personalRatings: next });
        return true;
      },
      customGames: [],
      customGamesOwnerId: null,
      unattributedCustomGames: [],
      addCustomGame: (title) => {
        const game = createCustomCatalogGame(title);
        set({ customGames: [...get().customGames, game] });
        return game;
      },
      addOwned: (id) => {
        const { owned, isPremium, wishlist } = get();
        if (owned.includes(id)) {
          if (wishlist.includes(id)) set({ wishlist: wishlist.filter((x) => x !== id) });
          return "exists";
        }
        if (!isPremium && owned.length >= FREE_VAULT_LIMIT) {
          set({
            upgradePrompt:
              "Free vaults hold up to 50 games. Upgrade to GameFinder Premium for unlimited vault storage.",
          });
          return "limit";
        }
        haptic(get().haptics);
        set({
          owned: [...owned, id],
          wishlist: wishlist.filter((x) => x !== id),
        });
        return "ok";
      },
      removeOwned: (id) => {
        if (!get().owned.includes(id)) return;
        set({
          owned: get().owned.filter((x) => x !== id),
          wishlist: get().wishlist.filter((x) => x !== id),
        });
      },
      toggleWishlist: (id) => set(toggleUnownedWishlist(get(), id)),

      plays: [],
      logPlay: (entry) => {
        const game = getGame(entry.bggId);
        const delta = entry.enjoyed ? 0.08 : -0.05;
        set({
          plays: [
            {
              ...entry,
              id: nid(),
              at: Date.now(),
            },
            ...get().plays,
          ],
          vibeWeights: game
            ? applyFeedbackDelta(get().vibeWeights, game, delta)
            : get().vibeWeights,
          pendingPlayPrompt: null,
        });
      },

      tablePlayers: [],
      addPlayer: (name) => {
        const trimmed = name.trim().slice(0, 20);
        if (!trimmed) return "empty";
        const list = get().tablePlayers;
        if (list.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) return "dup";
        if (list.length >= 16) return "limit";
        const color = PLAYER_COLORS[list.length % PLAYER_COLORS.length];
        set({
          tablePlayers: [...list, { id: nid(), name: trimmed, color, createdAt: Date.now() }],
        });
        return "ok";
      },
      ensurePlayer: ({ id, name, color }) => {
        const trimmed = name.trim().slice(0, 20);
        if (!trimmed) return null;
        const list = get().tablePlayers;
        const hit = list.find(
          (p) => (id && p.id === id) || p.name.toLowerCase() === trimmed.toLowerCase(),
        );
        if (hit) {
          if (color && hit.color !== color) {
            set({
              tablePlayers: list.map((p) => (p.id === hit.id ? { ...p, color } : p)),
            });
          }
          return hit.id;
        }
        if (list.length >= 16) return null;
        const pid = id ?? nid();
        set({
          tablePlayers: [
            ...list,
            {
              id: pid,
              name: trimmed,
              color: color || PLAYER_COLORS[list.length % PLAYER_COLORS.length],
              createdAt: Date.now(),
            },
          ],
        });
        return pid;
      },
      renamePlayer: (id, name) => {
        const trimmed = name.trim().slice(0, 20);
        if (!trimmed) return "empty";
        const list = get().tablePlayers;
        if (list.some((p) => p.id !== id && p.name.toLowerCase() === trimmed.toLowerCase())) {
          return "dup";
        }
        set({
          tablePlayers: list.map((p) => (p.id === id ? { ...p, name: trimmed } : p)),
        });
        return "ok";
      },
      removePlayer: (id) => {
        if (get().scoreSessions.some((session) => session.playerIds.includes(id))) return;
        set({
          tablePlayers: get().tablePlayers.filter((p) => p.id !== id),
          lastPlayerIds: get().lastPlayerIds.filter((x) => x !== id),
        });
      },

      scoreSessions: [],
      saveSession: (session) => {
        const full: ScoreSession = { ...session, id: nid(), at: Date.now() };
        haptic(get().haptics);
        set({
          scoreSessions: [full, ...get().scoreSessions],
          lastPlayerIds: full.playerIds,
        });
        const game = getGame(full.bggId);
        if (game) {
          get().logPlay({
            bggId: full.bggId,
            players: full.playerIds.length,
            durationMin: game.playtime.avg,
            enjoyed: true,
          });
        }
        return full;
      },
      deleteSession: (id) => set({ scoreSessions: get().scoreSessions.filter((s) => s.id !== id) }),
      lastPlayerIds: [],
      setLastPlayerIds: (ids) => set({ lastPlayerIds: ids }),

      vibeWeights: { ...DEFAULT_USER_WEIGHTS },
      giveFeedback: (bggId, type) => {
        const game = getGame(bggId);
        if (!game) return;
        const delta = type === "thumbs_up" ? 0.05 : -0.03;
        set({ vibeWeights: applyFeedbackDelta(get().vibeWeights, game, delta) });
      },

      theme: "light",
      toggleTheme: () => {
        const next = get().theme === "light" ? "dark" : "light";
        if (typeof document !== "undefined") {
          document.documentElement.classList.toggle("dark", next === "dark");
        }
        set({ theme: next });
      },
      haptics: true,
      setHaptics: (v) => set({ haptics: v }),

      pendingPlayPrompt: null,
      dismissPlayPrompt: () => set({ pendingPlayPrompt: null }),

      isPremium: false,
      entitlementReady: false,
      adEntitlement: "unknown",
      lastSurpriseId: null,
      setLastSurprise: (id) => set({ lastSurpriseId: id }),
      upgradePrompt: null,
      setUpgradePrompt: (v) => set({ upgradePrompt: v }),

      recPool: null,
      setRecPool: (v) => set({ recPool: v, lastResults: null, shownIds: [] }),

      pieceColor: DEFAULT_PIECE_COLOR,
      setPieceColor: (hex) => set({ pieceColor: normalizePieceColor(hex) }),
    }),
    {
      name: "gamefinder-v2",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        owned: s.owned,
        wishlist: s.wishlist,
        vaultOwnerId: s.vaultOwnerId,
        vaultArchives: s.vaultArchives,
        vaultBaselines: s.vaultBaselines,
        accountHistory: s.accountHistory,
        personalRatings: s.personalRatings,
        customGames: s.customGames,
        customGamesOwnerId: s.customGamesOwnerId,
        unattributedCustomGames: s.unattributedCustomGames,
        plays: s.plays,
        vibeWeights: s.vibeWeights,
        theme: s.theme,
        haptics: s.haptics,
        wizard: s.wizard,
        lastResults: s.lastResults,
        pendingPlayPrompt: s.pendingPlayPrompt,
        lastSurpriseId: s.lastSurpriseId,
        shownIds: s.shownIds,
        tablePlayers: s.tablePlayers,
        scoreSessions: s.scoreSessions,
        lastPlayerIds: s.lastPlayerIds,
        pieceColor: s.pieceColor,
      }),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...(persistedState as Partial<AppState>),
        ...normalizeVault({
          owned: (persistedState as Partial<AppState> | undefined)?.owned ?? currentState.owned,
          wishlist:
            (persistedState as Partial<AppState> | undefined)?.wishlist ?? currentState.wishlist,
        }),
        ...EMPTY_BROWSE,
        personalRatings: (persistedState as Partial<AppState> | undefined)?.personalRatings ?? {},
        isPremium: false,
        entitlementReady: false,
        adEntitlement: "unknown",
      }),
      migrate: (persistedState, version) => ({
        ...(persistedState as Partial<AppState>),
        lastResults: null,
        shownIds: [],
        customGamesOwnerId:
          version < 1
            ? "unattributed"
            : ((persistedState as Partial<AppState>).customGamesOwnerId ?? "unattributed"),
        unattributedCustomGames:
          (persistedState as Partial<AppState>).unattributedCustomGames ?? [],
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.theme === "dark" && typeof document !== "undefined") {
          document.documentElement.classList.add("dark");
        }
      },
    },
  ),
);
