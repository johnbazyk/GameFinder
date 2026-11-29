import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Dices, LockKeyhole, Mic, X } from "lucide-react";
import { FoxAvatar } from "@/components/fox-avatar";
import { Button } from "@/components/ui/button";
import { GameCover } from "@/components/game-cover";
import { useAppStore } from "@/lib/store";
import { formatAge, formatPlaytime, formatPlayers, pickSurprise } from "@/lib/scoring";
import type { Game } from "@/lib/types";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const owned = useAppStore((s) => s.owned);
  const premium = useAppStore((s) => s.entitlementReady && s.isPremium);
  const lastSurpriseId = useAppStore((s) => s.lastSurpriseId);
  const setLastSurprise = useAppStore((s) => s.setLastSurprise);
  const [surprise, setSurprise] = useState<Game | null>(null);
  const [surpriseMessage, setSurpriseMessage] = useState<string | null>(null);

  function rollSurprise() {
    if (!owned.length) {
      setSurprise(null);
      setSurpriseMessage(
        "Your vault is empty. Add a game to your vault before asking Finn to pick one.",
      );
      return;
    }
    const pick = pickSurprise(owned, lastSurpriseId ?? undefined);
    if (!pick) {
      setSurprise(null);
      setSurpriseMessage(
        "No playable games were found in your vault. Update your vault and try again.",
      );
      return;
    }
    setSurpriseMessage(null);
    setSurprise(pick);
    setLastSurprise(pick.bggId);
  }

  function closeSurprise() {
    setSurprise(null);
    setSurpriseMessage(null);
  }

  return (
    <Dialog.Root
      open={Boolean(surprise || surpriseMessage)}
      onOpenChange={(open) => {
        if (!open) closeSurprise();
      }}
    >
      <div className="home-finn-layout pb-8">
        <div className="home-finn-intro anim-rise flex flex-col items-center pt-3 text-center sm:pt-5">
          <FoxAvatar mood="hopeful" size="hero" />
          <h1 className="home-finn-title mt-4 max-w-md font-display text-3xl sm:text-4xl">
            What should we play right now?
          </h1>
        </div>

        <div className="home-finn-actions anim-rise mt-7 flex flex-col gap-3 sm:mt-9">
          <Button size="xl" className="w-full" onClick={() => navigate({ to: "/wizard" })}>
            Find a Game
            <ArrowRight className="size-5" />
          </Button>
          <Dialog.Trigger asChild>
            <Button size="lg" variant="secondary" className="w-full" onClick={rollSurprise}>
              <Dices className="size-4" />
              Surprise Me
            </Button>
          </Dialog.Trigger>
        </div>

        {surprise || surpriseMessage ? (
          <Dialog.Portal>
            <Dialog.Overlay className="app-modal-overlay fixed inset-0 z-50 bg-night/40" />
            <Dialog.Content className="app-bottom-sheet fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-background p-5 shadow-lift sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  {surprise && <FoxAvatar mood="surprise" size="sm" />}
                  <Dialog.Title className="text-xs font-bold uppercase tracking-[0.16em] text-fox">
                    {surprise ? "Finn’s Pick" : "Surprise Me"}
                  </Dialog.Title>
                </div>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center rounded-button hover:bg-muted"
                    aria-label="Close"
                  >
                    <X className="size-5" />
                  </button>
                </Dialog.Close>
              </div>
              {surprise ? (
                <>
                  <div className="mt-3 flex gap-4">
                    <GameCover game={surprise} className="w-24 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl break-words">{surprise.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatPlayers(surprise)} players · {formatPlaytime(surprise)} ·{" "}
                        {formatAge(surprise)}
                      </p>
                      <Dialog.Description className="mt-3 text-sm">
                        A random pick from your Vault, without applying filters.
                      </Dialog.Description>
                    </div>
                  </div>
                  <Button asChild className="mt-5 w-full">
                    <Link to="/game/$id" params={{ id: surprise.bggId }}>
                      View Game
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild className="mt-2 w-full" variant="secondary">
                    <Link to="/game/$id/teach" params={{ id: surprise.bggId }}>
                      {premium ? <Mic className="size-4" /> : <LockKeyhole className="size-4" />}
                      Teach Me{premium ? "" : " · Premium"}
                    </Link>
                  </Button>
                  <Button className="mt-2 w-full" variant="ghost" onClick={rollSurprise}>
                    <Dices className="size-4" /> Surprise Me Again
                  </Button>
                </>
              ) : (
                <>
                  <Dialog.Description className="mt-4 text-sm text-muted-foreground">
                    {surpriseMessage}
                  </Dialog.Description>
                  <Button asChild className="mt-5 w-full">
                    <Link to="/vault">Open your vault</Link>
                  </Button>
                </>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </div>
    </Dialog.Root>
  );
}
