import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listHousehold, type HouseholdPerson } from "@/lib/social";
import { MAX_PLAYER_COUNT } from "@/lib/types";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function PlayersTonight() {
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const userId = user?.id;
  const players = useAppStore((s) => s.tablePlayers);
  const owner = useAppStore((s) => s.vaultOwnerId);
  const ensurePlayer = useAppStore((s) => s.ensurePlayer);
  const lastPlayerIds = useAppStore((s) => s.lastPlayerIds);
  const setLastPlayerIds = useAppStore((s) => s.setLastPlayerIds);
  const setWizard = useAppStore((s) => s.setWizard);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const [house, setHouse] = useState<HouseholdPerson[]>([]);

  const seated = [...new Set(lastPlayerIds.filter((id) => players.some((p) => p.id === id)))];

  useEffect(() => {
    setHouse([]);
    if (!userId) return;
    let active = true;
    void listHousehold()
      .then((people) => {
        if (!active || useAppStore.getState().vaultOwnerId !== owner) return;
        setHouse(people);
        for (const p of people) {
          ensurePlayer({ id: `u:${p.userId}`, name: p.displayName, color: p.pieceColor });
        }
      })
      .catch(() => {
        if (active) setHouse([]);
      });
    return () => {
      active = false;
    };
  }, [userId, owner, ensurePlayer]);

  function seat(ids: string[]) {
    const saved = new Set(useAppStore.getState().tablePlayers.map((p) => p.id));
    setLastPlayerIds([...new Set(ids)].filter((id) => saved.has(id)));
  }

  function toggle(id: string) {
    seat(seated.includes(id) ? seated.filter((x) => x !== id) : [...seated, id]);
  }

  function pick(label: string, id?: string) {
    const pid = ensurePlayer({ id, name: label });
    if (!pid) {
      toast("Your saved roster holds up to 16 players.");
      return;
    }
    if (!seated.includes(pid)) seat([...seated, pid]);
    setName("");
    setOpen(false);
  }

  function add() {
    const q = name.trim();
    if (!q) return;
    const match = suggestions[0];
    if (match && match.name.toLowerCase() === q.toLowerCase()) {
      pick(match.name, match.id);
      return;
    }
    pick(q);
  }

  const q = name.trim().toLowerCase();
  const suggestions = useMemo(() => {
    const fromHouse = house.map((p) => {
      const id =
        players.find(
          (x) => x.id === `u:${p.userId}` || x.name.toLowerCase() === p.displayName.toLowerCase(),
        )?.id ?? `u:${p.userId}`;
      return { id, name: p.displayName };
    });
    const extra = players
      .filter(
        (p) =>
          !fromHouse.some((h) => h.id === p.id || h.name.toLowerCase() === p.name.toLowerCase()),
      )
      .map((p) => ({ id: p.id, name: p.name }));
    const all = [...fromHouse, ...extra];
    const unique = all.filter(
      (p, i) => all.findIndex((x) => x.name.toLowerCase() === p.name.toLowerCase()) === i,
    );
    if (!q) return unique.filter((p) => !seated.includes(p.id)).slice(0, 8);
    return unique
      .filter((p) => p.name.toLowerCase().includes(q) && !seated.includes(p.id))
      .slice(0, 6);
  }, [house, players, q, seated]);

  return (
    <section className="anim-rise mt-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">Saved players</h2>
        <span role="status" className="text-sm font-semibold text-muted-foreground">
          {seated.length} selected
        </span>
      </div>
      {players.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            disabled={seated.length === players.length}
            onClick={() => seat(players.map((p) => p.id))}
          >
            Select all
          </Button>
          <Button variant="ghost" disabled={!seated.length} onClick={() => seat([])}>
            Clear selection
          </Button>
        </div>
      )}
      {players.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {players.map((p) => {
            const on = seated.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p.id)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold",
                  on ? "bg-fox text-cream" : "bg-muted text-muted-foreground",
                )}
              >
                <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                {p.name}
                {on && <Check aria-hidden="true" className="size-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          {user
            ? "People from your tables appear here. Select tonight’s players or add guests without accounts."
            : "Add and select the people joining game night. Finn remembers these names for next time."}
        </p>
      )}
      <form
        className="relative mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 160)}
          placeholder={house.length ? "Add a guest or find a name" : "Add a name"}
          maxLength={20}
          autoComplete="off"
          className="min-h-11 flex-1 rounded-card border border-border bg-card px-3 text-sm"
          aria-label="Add a player"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        />
        <Button
          type="submit"
          variant="secondary"
          className="min-h-11 px-3"
          aria-label="Add"
          disabled={!name.trim()}
        >
          <Plus className="size-4" />
        </Button>
        {open && suggestions.length ? (
          <ul className="absolute left-0 right-12 top-[calc(100%+0.25rem)] z-20 overflow-hidden rounded-card bg-card shadow-lift">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center px-3 text-left text-sm font-semibold hover:bg-muted"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(s.name, s.id)}
                >
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>
      {seated.length > MAX_PLAYER_COUNT && (
        <p className="mt-3 text-sm text-muted-foreground">
          Find a Game uses its existing 13+ group-size filter. Check the recommended game’s actual
          maximum for your {seated.length} players.
        </p>
      )}
      {seated.length ? (
        <Button
          className="mt-4 h-auto min-h-12 w-full whitespace-normal py-3"
          variant="primary"
          onClick={() => {
            setWizard({ players: Math.min(MAX_PLAYER_COUNT, seated.length) });
            void navigate({ to: "/wizard" });
          }}
        >
          Use {seated.length >= MAX_PLAYER_COUNT ? "13+" : seated.length} player
          {seated.length === 1 ? "" : "s"} for Find a Game
        </Button>
      ) : null}
    </section>
  );
}
