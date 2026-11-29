import { SubscriptionTestControl } from "@/components/subscription-test-control";
import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Camera, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FoxAvatar } from "@/components/fox-avatar";
import { Button } from "@/components/ui/button";
import { ScanGames } from "@/components/scan-games";
import { useAppStore } from "@/lib/store";
import { getGame } from "@/lib/scoring";
import { toast } from "sonner";
import { FREE_VAULT_LIMIT } from "@/lib/types";
import { useFlag } from "@/lib/flags";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMyProfile, updateMyProfile } from "@/lib/social";
import { PieceSwatch } from "@/components/piece-swatch";
import { BILLING } from "@/lib/billing";

export const Route = createFileRoute("/profile")({ component: ProfilePage });

function ProfilePage() {
  const owned = useAppStore((s) => s.owned);
  const plays = useAppStore((s) => s.plays);
  const customGames = useAppStore((s) => s.customGames);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const haptics = useAppStore((s) => s.haptics);
  const setHaptics = useAppStore((s) => s.setHaptics);
  const isPremium = useAppStore((s) => s.isPremium);
  const pieceColor = useAppStore((s) => s.pieceColor);
  const setPieceColor = useAppStore((s) => s.setPieceColor);
  const enjoyed = plays.filter((p) => p.enjoyed).length;
  const { user, isPending } = useCurrentUserState();
  const userId = user?.id;
  const userDisplayName = user?.displayName;
  const [scan, setScan] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [profileLoading, setProfileLoading] = useState(Boolean(userId));
  const [nameBusy, setNameBusy] = useState(false);
  const [colorBusy, setColorBusy] = useState(false);
  const nameLock = useRef(false);
  const colorLock = useRef(false);
  const hash = useRouterState({ select: (state) => state.location.hash });
  const settingsRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (hash !== "settings" && hash !== "#settings") return;
    const frame = requestAnimationFrame(() => {
      settingsRef.current?.focus({ preventScroll: true });
      settingsRef.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const scanOn = useFlag("scan_games");

  useEffect(() => {
    setDisplayName("");
    setSavedName("");
    setProfileLoading(Boolean(userId));
    if (!userId) return;
    let current = true;
    const initialColor = useAppStore.getState().pieceColor;
    void getMyProfile()
      .then((p) => {
        if (!current) return;
        setDisplayName(p.displayName);
        setSavedName(p.displayName);
        if (p.pieceColor && useAppStore.getState().pieceColor === initialColor)
          setPieceColor(p.pieceColor);
      })
      .catch(() => {
        if (current) {
          setDisplayName(userDisplayName ?? "");
          setSavedName(userDisplayName ?? "");
        }
      })
      .finally(() => {
        if (current) setProfileLoading(false);
      });
    return () => {
      current = false;
    };
  }, [setPieceColor, userDisplayName, userId]);

  return (
    <div className="pb-10">
      <div className="flex flex-col items-center text-center">
        <FoxAvatar mood="profile" size="lg" />
        <h1 className="mt-3 font-display text-3xl">
          {isPending ? "Your table" : savedName || user?.displayName || "Your table"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {user
            ? "Signed in. Vault syncs to this account."
            : isPremium
              ? "GameFinder Premium is on this device."
              : "Finn remembers this device. Sign in when you want a family table."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <SignedOut>
            <Link
              to="/login"
              search={{ next: "/profile" }}
              className="inline-flex h-10 items-center rounded-full bg-fox px-4 text-sm font-bold text-cream"
            >
              Sign in
            </Link>
          </SignedOut>
          <SignedIn>
            <UserButton hideIdentity />
          </SignedIn>
        </div>
      </div>

      {import.meta.env.DEV && <SubscriptionTestControl />}
      <dl className="mt-8 grid grid-cols-3 gap-3">
        <Stat label="On the shelf" value={owned.length} />
        <Stat label="Plays logged" value={plays.length} />
        <Stat label="Loved" value={enjoyed} />
      </dl>

      <Link
        to="/circle"
        className="mt-3 flex items-center justify-between rounded-card bg-card px-4 py-4 shadow-card"
      >
        <span>
          <span className="flex items-center gap-2 font-display text-xl">
            <Users className="size-5 text-fox" />
            Tables
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            Family, friends, shared shelves, and invites.
          </span>
        </span>
        <span className="text-sm font-semibold text-sky">Open</span>
      </Link>

      {user ? (
        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = displayName.trim();
            if (!name || name === savedName || nameLock.current || profileLoading || !userId)
              return;
            nameLock.current = true;
            setNameBusy(true);
            void updateMyProfile({ data: { displayName: name, expectedUserId: userId } })
              .then(() => {
                if (useAppStore.getState().vaultOwnerId !== userId) return;
                setDisplayName(name);
                setSavedName(name);
                toast.success("Display name saved.");
              })
              .catch(() => {
                if (useAppStore.getState().vaultOwnerId === userId)
                  toast.error("Could not save your display name. Try again.");
              })
              .finally(() => {
                nameLock.current = false;
                setNameBusy(false);
              });
          }}
        >
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={32}
            required
            disabled={nameBusy || profileLoading}
            aria-label="Display name"
            placeholder="Display name"
            className="min-w-0 flex-1 rounded-card bg-card px-3 py-3 text-sm shadow-card outline-none ring-fox/40 focus:ring-2"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={
              profileLoading || nameBusy || !displayName.trim() || displayName.trim() === savedName
            }
          >
            {nameBusy ? "Saving…" : "Save"}
          </Button>
        </form>
      ) : null}

      <section className="mt-6 rounded-card bg-card p-4 shadow-card">
        <PieceSwatch
          value={pieceColor}
          disabled={colorBusy || profileLoading}
          onChange={(hex) => {
            if (profileLoading || colorLock.current || hex === pieceColor) return;
            if (!userId) {
              setPieceColor(hex);
              return;
            }
            colorLock.current = true;
            setColorBusy(true);
            void updateMyProfile({ data: { pieceColor: hex, expectedUserId: userId } })
              .then(() => {
                if (useAppStore.getState().vaultOwnerId === userId) setPieceColor(hex);
              })
              .catch(() => {
                if (useAppStore.getState().vaultOwnerId === userId)
                  toast.error("Could not save your color. Try again.");
              })
              .finally(() => {
                colorLock.current = false;
                setColorBusy(false);
              });
          }}
        />
        <p className="mt-2 text-sm text-muted-foreground">
          Dice and pieces take this color in every game you sit down for.
        </p>
      </section>

      <section className="mt-8 rounded-card bg-card p-4 shadow-card">
        <h2 className="font-display text-xl">
          {isPremium ? "You're on Premium" : "GameFinder Premium"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isPremium
            ? "Unlimited Vault, no ads, exact-score filters, personal ratings, Teach Me, Ask Finn, and Scores & Win History."
            : `Free includes up to ${FREE_VAULT_LIMIT} Vault games and ads. Premium is ${BILLING.monthly.price} or ${BILLING.yearly.price}.`}
        </p>
        <Button className="mt-4 w-full" variant={isPremium ? "secondary" : "primary"} asChild>
          <Link to="/premium" search={{ session_id: "" }}>
            {isPremium ? "View plan" : "Compare plans"}
          </Link>
        </Button>
      </section>

      {scanOn ? (
        <section className="mt-8 space-y-2">
          <h2 className="font-display text-xl">Shelf</h2>
          <Row
            title="Scan Games"
            hint="Photograph a shelf. Local recognition by default."
            action={
              <Button size="sm" variant="secondary" onClick={() => setScan(true)}>
                <Camera className="size-4" />
                Scan
              </Button>
            }
          />
        </section>
      ) : null}

      <section className="mt-8 space-y-2">
        <h2
          id="settings"
          ref={settingsRef}
          tabIndex={-1}
          className="scroll-mt-20 font-display text-xl"
        >
          Settings
        </h2>
        <Row
          title="Appearance"
          hint={theme === "dark" ? "Dark mode is active." : "Light mode is active."}
          action={
            <Button
              size="sm"
              variant="secondary"
              role="switch"
              aria-label="Dark mode"
              aria-checked={theme === "dark"}
              onClick={toggleTheme}
            >
              {theme === "dark" ? "On" : "Off"}
            </Button>
          }
        />
        <Row
          title="Haptics"
          hint="Vibration feedback on supported devices."
          action={
            <Button
              size="sm"
              variant={haptics ? "primary" : "outline"}
              role="switch"
              aria-label="Haptics"
              aria-checked={haptics}
              onClick={() => setHaptics(!haptics)}
            >
              {haptics ? "On" : "Off"}
            </Button>
          }
        />
      </section>

      {plays.length ? (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl">Recent plays</h2>
            <Link to="/recently-played" className="text-sm font-semibold text-sky">
              View history
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-border rounded-card bg-card shadow-card">
            {plays.slice(0, 3).map((p) => {
              const g = getGame(p.bggId);
              return (
                <li key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="font-semibold">
                    {g?.name ??
                      customGames.find((game) => game.id === p.bggId)?.title ??
                      "Unknown game"}
                  </span>
                  <span className={p.enjoyed ? "text-moss" : "text-berry"}>
                    {p.enjoyed ? "Loved" : "Passed"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <ScanGames open={scan} onClose={() => setScan(false)} />
      {import.meta.env.DEV && (
        <p className="mt-10 text-center text-xs text-muted-foreground">
          <Link to="/internal/flags" className="font-semibold text-sky">
            Internal flags
          </Link>
        </p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-card bg-card px-3 py-4 text-center shadow-card">
      <dt className="text-[11px] font-semibold text-muted-foreground">{label}</dt>
      <dd className="font-display text-2xl">{value}</dd>
    </div>
  );
}

function Row({ title, hint, action }: { title: string; hint: string; action: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-card bg-card px-4 py-3 shadow-card">
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {action}
    </div>
  );
}
