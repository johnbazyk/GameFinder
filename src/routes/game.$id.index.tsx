import { GameCharacterDetails } from "@/components/game-character-details";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ExternalLink, Heart, Library, LockKeyhole, Mic, Play, Trophy } from "lucide-react";
import { toast } from "sonner";
import { GameCover } from "@/components/game-cover";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { GameRow } from "@/components/match-card";
import { displayedMatchReason, ratingExplanation } from "@/lib/application-ratings";
import { getGame, similarGames, formatPlaytime, formatPlayers, formatAge } from "@/lib/scoring";
import { useAppStore, savedGameMatch } from "@/lib/store";
import { amazonSearchUrl } from "@/lib/affiliate";
import { useFlag } from "@/lib/flags";
import { SIMILARITY_CONTEXT } from "@/lib/game-similarity";

export const Route = createFileRoute("/game/$id/")({ component: GamePage });

function GamePage() {
  const { id } = Route.useParams();
  const game = getGame(id);
  const customGame = useAppStore((s) => s.customGames.find((entry) => entry.id === id));
  const entitlementReady = useAppStore((s) => s.entitlementReady);
  const premium = useAppStore((s) => s.entitlementReady && s.isPremium);
  const ownedIds = useAppStore((s) => s.owned);
  const owned = ownedIds.includes(id);
  const wish = useAppStore((s) => s.wishlist.includes(id));
  const addOwned = useAppStore((s) => s.addOwned);
  const removeOwned = useAppStore((s) => s.removeOwned);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const logPlay = useAppStore((s) => s.logPlay);
  const match = useAppStore((s) =>
    savedGameMatch(s.lastResults, id, s.entitlementReady, s.isPremium),
  );
  const context = match?.ratingContext ?? SIMILARITY_CONTEXT;
  const reason = match
    ? displayedMatchReason(match)
    : game
      ? ratingExplanation(game, {
          ...context,
          players: null,
          ageBand: null,
          vibes: [],
          exactTraits: null,
          ratingTargets: {},
          ratingEdition: undefined,
          ratingPlayMode: undefined,
        })
      : "";
  const [logging, setLogging] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [enjoyed, setEnjoyed] = useState(true);
  const amazonOn = useFlag("amazon_cta");

  if (!game) {
    if (customGame) {
      return (
        <section className="space-y-4 pb-10">
          <div className="grid aspect-[5/7] max-h-72 place-items-center rounded-card bg-muted text-sm font-semibold text-muted-foreground">
            Custom game
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-fox">
              Personal catalog entry
            </p>
            <h1 className="mt-1 font-display text-3xl">{customGame.title}</h1>
          </div>
          <p className="rounded-card bg-muted px-4 py-3 text-sm text-muted-foreground">
            Player count, age, playtime, and rule sources are unknown. This entry is kept in your
            personal catalog but will not be recommended against hard filters until verified details
            are added.
          </p>
          {owned ? (
            <Button className="w-full" variant="outline" onClick={() => setConfirmRemove(id)}>
              Remove from Vault
            </Button>
          ) : (
            <Button className="w-full" disabled={!entitlementReady} onClick={() => addOwned(id)}>
              <Library className="size-4" />
              Add to Vault
            </Button>
          )}
          {!owned && (
            <Button
              className="w-full"
              variant={wish ? "secondary" : "outline"}
              disabled={!entitlementReady}
              onClick={() => toggleWishlist(id)}
            >
              <Heart className={wish ? "size-4 fill-fox text-fox" : "size-4"} />
              {wish ? "Remove from Wishlist" : "Add to Wishlist"}
            </Button>
          )}
          {confirmRemove === id && (
            <RemoveConfirmation
              name={customGame.title}
              onCancel={() => setConfirmRemove(null)}
              onConfirm={() => {
                removeOwned(id);
                setConfirmRemove(null);
                toast("Removed from your Vault");
              }}
            />
          )}
          <p className="text-xs text-muted-foreground">
            Finn is unavailable for this entry until a correct edition and authorized source are
            identified.
          </p>
        </section>
      );
    }
    return (
      <EmptyState
        mood="shrug"
        title="Game not found"
        body="Finn doesn't have that one in the catalog."
        cta="Back to discover"
        onCta={() => history.back()}
      />
    );
  }

  const related = similarGames(game, undefined, context, undefined, ownedIds);
  const amazon = amazonSearchUrl(game.name);
  const bgg = /^\d+$/.test(game.bggId)
    ? `https://boardgamegeek.com/boardgame/${game.bggId}`
    : `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=${encodeURIComponent(game.name)}`;

  return (
    <div className="pb-10">
      <div className="flex gap-4">
        <GameCover game={game} className="w-28 shrink-0 sm:w-36" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-fox">
            {game.yearPublished} · {game.designer}
          </p>
          <h1 className="mt-1 font-display text-3xl">{game.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {formatPlayers(game)} players · {formatPlaytime(game)} · {formatAge(game)}
          </p>
          <p className="mt-2 text-sm font-semibold">BGG Rating: {game.bggRating.toFixed(1)} / 10</p>
        </div>
      </div>

      {reason ? <p className="mt-4 rounded-card bg-fox/10 px-4 py-3 text-sm">{reason}</p> : null}

      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {owned ? (
          <>
            <Button variant="moss" disabled>
              <Library className="size-4" />
              In Your Vault
            </Button>
            <Button variant="outline" onClick={() => setConfirmRemove(game.bggId)}>
              Remove from Vault
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="primary"
              disabled={!entitlementReady}
              onClick={() => {
                const r = addOwned(game.bggId);
                if (r === "ok") toast("Added to your vault");
              }}
            >
              <Library className="size-4" />
              Add to Vault
            </Button>
            <Button
              variant={wish ? "secondary" : "outline"}
              disabled={!entitlementReady}
              onClick={() => {
                toggleWishlist(game.bggId);
                toast(wish ? "Removed from your Wishlist" : "Added to your Wishlist");
              }}
            >
              <Heart className={wish ? "size-4 fill-fox text-fox" : "size-4"} />
              {wish ? "Remove from Wishlist" : "Add to Wishlist"}
            </Button>
          </>
        )}
      </div>
      {confirmRemove === game.bggId && (
        <RemoveConfirmation
          name={game.name}
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => {
            removeOwned(game.bggId);
            setConfirmRemove(null);
            toast("Removed from your Vault");
          }}
        />
      )}
      <Button className="mt-3 w-full" variant="secondary" asChild>
        <Link to="/game/$id/teach" params={{ id: game.bggId }}>
          {premium ? <Mic className="size-4" /> : <LockKeyhole className="size-4" />}
          Teach Me{premium ? "" : " · Premium"}
        </Link>
      </Button>
      <p className="mt-5 text-pretty leading-relaxed">{game.description}</p>

      <GameCharacterDetails key={game.bggId} game={game} context={context} />

      <section className="mt-6 rounded-card bg-card p-4 shadow-card">
        <h2 className="font-display text-xl">Scorecard</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Track scores and winning records, or quickly log a play.
        </p>
        <Button className="mt-3 w-full" asChild>
          <Link to="/game/$id/score" params={{ id: game.bggId }}>
            {premium ? <Trophy className="size-4" /> : <LockKeyhole className="size-4" />}
            Open Scorecard{premium ? "" : " · Premium"}
          </Link>
        </Button>
        {logging ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-muted-foreground">Quick vibe check instead?</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                aria-pressed={enjoyed}
                variant={enjoyed ? "primary" : "outline"}
                onClick={() => setEnjoyed(true)}
              >
                We loved it
              </Button>
              <Button
                size="sm"
                aria-pressed={!enjoyed}
                variant={!enjoyed ? "berry" : "outline"}
                onClick={() => setEnjoyed(false)}
              >
                Not our night
              </Button>
            </div>
            <Button
              onClick={() => {
                logPlay({
                  bggId: game.bggId,
                  players: game.players.best[0] ?? game.players.min,
                  durationMin: game.playtime.avg,
                  enjoyed,
                });
                setLogging(false);
                toast("Logged. Finn is pleased.");
              }}
            >
              Save play
            </Button>
            <Button variant="ghost" onClick={() => setLogging(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button className="mt-3 w-full" variant="ghost" onClick={() => setLogging(true)}>
            <Play className="size-4" />
            Just log that we played
          </Button>
        )}
      </section>

      {!owned && amazonOn ? (
        <a
          href={amazon}
          target="_blank"
          rel="noreferrer sponsored"
          className="mt-6 flex items-center justify-between rounded-card bg-fox px-4 py-4 text-cream shadow-card"
        >
          <div>
            <p className="font-display text-lg">Find a copy</p>
            <p className="text-sm text-cream/80">Search Amazon</p>
          </div>
          <ExternalLink className="size-5" />
        </a>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={bgg}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-card px-3 py-1.5 text-sm font-semibold text-sky ring-1 ring-border"
        >
          BoardGameGeek
        </a>
      </div>

      {game.expansions?.length ? (
        <section className="mt-8">
          <h2 className="font-display text-xl">Expansions</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {game.expansions.map((e) => (
              <li key={e.bggId} className="text-muted-foreground">
                {e.name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {related.length ? (
        <section className="mt-8">
          <h2 className="mb-2 font-display text-xl">Similar Games</h2>
          <div
            aria-label="Similar game recommendations"
            className="divide-y divide-border rounded-card bg-card px-3 py-1 shadow-card"
          >
            {related.map((g) => (
              <GameRow key={g.bggId} game={g} showOwnership />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RemoveConfirmation({
  name,
  onCancel,
  onConfirm,
}: {
  name: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <section
      aria-label="Confirm Vault removal"
      className="mt-3 rounded-card bg-card p-4 ring-1 ring-border"
    >
      <p className="text-sm">
        Remove {name} from your Vault? Finn will no longer recommend it as owned.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" onClick={onCancel}>
          Keep game
        </Button>
        <Button variant="berry" onClick={onConfirm}>
          Confirm removal
        </Button>
      </div>
    </section>
  );
}
