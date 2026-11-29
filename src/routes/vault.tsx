import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Camera, Plus, Search, X } from "lucide-react";
import { AddGameDialog } from "@/components/add-game-dialog";
import { ScanGames } from "@/components/scan-games";
import { EmptyState } from "@/components/empty-state";
import { GameCover } from "@/components/game-cover";
import { Button } from "@/components/ui/button";
import { getGame } from "@/lib/scoring";
import { useAppStore } from "@/lib/store";
import { FREE_VAULT_LIMIT } from "@/lib/types";
import { useFlag } from "@/lib/flags";
import type { CatalogGameRecord } from "@/lib/catalog-foundation";
import type { Game } from "@/lib/types";

export const Route = createFileRoute("/vault")({ component: VaultPage });

function VaultPage() {
  const owned = useAppStore((s) => s.owned);
  const wishlist = useAppStore((s) => s.wishlist);
  const customGames = useAppStore((s) => s.customGames);
  const ready = useAppStore((s) => s.entitlementReady);
  const isPremium = useAppStore((s) => s.isPremium);
  const [scan, setScan] = useState(false);
  const [manual, setManual] = useState(false);
  const tab = useAppStore((s) => s.vaultTab);
  const q = useAppStore((s) => s.vaultQueries[s.vaultTab]);
  const setTab = (value: "owned" | "wish") => useAppStore.setState({ vaultTab: value });
  const setQ = (value: string) =>
    useAppStore.setState((s) => ({ vaultQueries: { ...s.vaultQueries, [s.vaultTab]: value } }));
  const scanOn = useFlag("scan_games");

  const games = useMemo(() => {
    const ids = tab === "owned" ? owned : wishlist;
    return ids
      .map((id) => getGame(id) ?? customGames.find((game) => game.id === id))
      .filter((game): game is Game | CatalogGameRecord => Boolean(game))
      .sort((a, b) =>
        ("name" in a ? a.name : a.title).localeCompare("name" in b ? b.name : b.title),
      );
  }, [owned, wishlist, customGames, tab]);

  const filtered = q.trim()
    ? games.filter((game) =>
        ("name" in game ? game.name : game.title).toLowerCase().includes(q.trim().toLowerCase()),
      )
    : games;

  if (owned.length === 0 && wishlist.length === 0 && tab === "owned") {
    return (
      <>
        <div className="mb-4 flex gap-2">
          <Tab on={true} onClick={() => setTab("owned")}>
            Owned
          </Tab>
          <Tab on={false} onClick={() => setTab("wish")}>
            Wishlist
          </Tab>
        </div>
        <EmptyState
          pageHeading
          mood="shelf"
          title="What's on your shelf?"
          body={
            scanOn
              ? "Scan a photo of your games, or search by title. Owned games are what Finn recommends first."
              : "Search by title to stock your vault. Owned games are what Finn recommends first."
          }
          cta={scanOn ? "Scan Games" : "Search by title"}
          onCta={() => (scanOn ? setScan(true) : setManual(true))}
        />
        <div className="flex flex-col items-center gap-2">
          {scanOn ? (
            <Button variant="secondary" onClick={() => setManual(true)}>
              Can't scan it? Search by title.
            </Button>
          ) : null}
        </div>
        {ready && <VaultLimitNotice isPremium={isPremium} ownedCount={owned.length} />}
        <ScanGames open={scan} onClose={() => setScan(false)} />
        <AddGameDialog open={manual} collection={tab} onClose={() => setManual(false)} />
      </>
    );
  }

  return (
    <div className="pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Vault</h1>
          <p className="text-sm text-muted-foreground">
            {owned.length}
            {!ready ? " · checking plan" : !isPremium ? ` / ${FREE_VAULT_LIMIT}` : ""} owned ·{" "}
            {wishlist.length} wishlisted
          </p>
        </div>
        {tab === "wish" ? (
          <Button onClick={() => setManual(true)}>
            <Plus className="size-4" />
            Add to Wishlist
          </Button>
        ) : scanOn ? (
          <Button onClick={() => setScan(true)}>
            <Camera className="size-4" />
            Scan Games
          </Button>
        ) : (
          <Button onClick={() => setManual(true)}>
            <Plus className="size-4" />
            Add
          </Button>
        )}
      </div>

      {ready && <VaultLimitNotice isPremium={isPremium} ownedCount={owned.length} />}

      <div className="mt-4 flex gap-2">
        <Tab
          on={tab === "owned"}
          onClick={() => {
            setTab("owned");
          }}
        >
          Owned
        </Tab>
        <Tab
          on={tab === "wish"}
          onClick={() => {
            setTab("wish");
          }}
        >
          Wishlist
        </Tab>
      </div>

      {tab === "owned" && scanOn && (
        <Button variant="outline" className="mt-3 w-full" onClick={() => setManual(true)}>
          <Search className="size-4" /> Search by title to add
        </Button>
      )}
      <div className="mt-4 flex items-center gap-2 rounded-button bg-card px-3 ring-1 ring-border">
        <Search className="size-4 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={tab === "owned" ? "Search your vault" : "Search your wishlist"}
          placeholder={tab === "owned" ? "Search your vault" : "Search your wishlist"}
          className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {q && (
          <button
            type="button"
            aria-label="Clear collection search"
            className="grid size-11 shrink-0 place-items-center rounded-button"
            onClick={() => setQ("")}
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {q.trim() && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {filtered.length} of {games.length} games
        </p>
      )}

      {!filtered.length && (
        <p className="mt-5 text-sm text-muted-foreground">
          {q.trim()
            ? "No saved games match your search."
            : tab === "wish"
              ? "Your Wishlist is empty. Search the catalog to add games."
              : "Your Vault is empty."}
        </p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {filtered.map((game) => {
          const isLegacyGame = "bggId" in game;
          const id = isLegacyGame ? game.bggId : game.id;
          const title = isLegacyGame ? game.name : game.title;
          return (
            <Link key={id} to="/game/$id" params={{ id }} aria-label={title} title={title}>
              <GameCover
                game={{ name: title, bggId: id }}
                className="vault-cover aspect-[5/7] w-full"
              />
            </Link>
          );
        })}
      </div>

      <ScanGames open={scan} onClose={() => setScan(false)} />
      <AddGameDialog open={manual} collection={tab} onClose={() => setManual(false)} />
    </div>
  );
}

function VaultLimitNotice({ isPremium, ownedCount }: { isPremium: boolean; ownedCount: number }) {
  if (isPremium || ownedCount < FREE_VAULT_LIMIT) return null;
  const atLimit = ownedCount >= FREE_VAULT_LIMIT;
  return (
    <div className="mt-4 rounded-card bg-muted px-4 py-3 text-sm">
      <p>Your free Vault is full. Premium unlocks unlimited games.</p>
      {atLimit ? (
        <Link
          to="/premium"
          search={{ session_id: "" }}
          className="mt-2 inline-block font-semibold text-sky"
        >
          Explore Premium
        </Link>
      ) : null}
    </div>
  );
}

function Tab({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={
        on
          ? "min-h-11 rounded-full bg-fox px-4 py-1.5 text-sm font-semibold text-cream"
          : "min-h-11 rounded-full bg-card px-4 py-1.5 text-sm font-semibold ring-1 ring-border"
      }
    >
      {children}
    </button>
  );
}
