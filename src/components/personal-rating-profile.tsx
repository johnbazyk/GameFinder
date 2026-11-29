import { useState } from "react";
import { DIMENSIONS, type Game, type WizardContext } from "@/lib/types";
import { gameRating } from "@/lib/application-ratings";
import {
  personalRatingIdentity,
  readPersonalRatings,
  type PersonalRatings,
} from "@/lib/personal-ratings";
import { useAppStore } from "@/lib/store";
import { RatingProfile } from "./rating-profile";
import { LockKeyhole } from "lucide-react";
import { Button } from "./ui/button";

const labels = {
  luck: "Luck",
  strategy: "Strategy",
  skill: "Skill",
  social: "Social Interaction",
  complexity: "Complexity",
  replayability: "Replayability",
  resourceMgmt: "Resource Management",
};
export function PersonalRatingProfile({ game, context }: { game: Game; context: WizardContext }) {
  const owner = useAppStore((s) => s.vaultOwnerId);
  const allowed = useAppStore((s) => s.entitlementReady && s.isPremium);
  const archive = useAppStore((s) => s.personalRatings);
  const save = useAppStore((s) => s.savePersonalRatings);
  const upgrade = useAppStore((s) => s.setUpgradePrompt);
  const [editing, setEditing] = useState(false);
  const [personal, setPersonal] = useState(false);
  const [draft, setDraft] = useState<PersonalRatings>({});
  const [editOwner, setEditOwner] = useState(owner);
  const baseline: WizardContext = {
    ...context,
    players: null,
    ageBand: null,
    ratingEdition: undefined,
    ratingPlayMode: undefined,
    vibes: [],
    exactTraits: null,
    ratingTargets: {},
  };
  const edits = readPersonalRatings(archive, owner, game, allowed);
  const has = Object.keys(edits).length > 0;
  const supported =
    !!personalRatingIdentity(game) &&
    DIMENSIONS.every((k) => gameRating(game, k, baseline).value !== null);
  return (
    <>
      <RatingProfile
        game={game}
        initialContext={personal && allowed && has ? baseline : context}
        personal={personal && allowed ? edits : undefined}
      />
      {supported && (
        <section className="space-y-2 rounded-card bg-card p-4">
          {allowed && has && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={personal ? "outline" : "secondary"}
                aria-pressed={!personal}
                onClick={() => setPersonal(false)}
              >
                GameFinder profile
              </Button>
              <Button
                size="sm"
                variant={personal ? "secondary" : "outline"}
                aria-pressed={personal}
                onClick={() => setPersonal(true)}
              >
                My profile
              </Button>
            </div>
          )}
          <Button
            className="min-h-11"
            variant="outline"
            aria-expanded={editing && allowed && editOwner === owner}
            onClick={() => {
              if (!allowed) {
                upgrade("Premium unlocks personal game rating adjustments.");
                return;
              }
              setDraft(edits);
              setEditOwner(owner);
              setEditing(true);
            }}
          >
            {!allowed && <LockKeyhole aria-hidden="true" className="size-4" />}
            {allowed ? "Adjust my ratings" : "Premium · Adjust my ratings"}
          </Button>
          {editing && allowed && editOwner === owner && (
            <fieldset className="space-y-3">
              <legend className="font-semibold">My ratings</legend>
              <p className="text-sm">
                Adjust your private seven-dimension profile. The shared GameFinder ratings and
                recommendations stay unchanged. Saved on this device.
              </p>
              {DIMENSIONS.map((k) => (
                <label key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span>{labels[k]}</span>
                  <select
                    className="min-h-11 max-w-[50%] rounded-button bg-background px-2 ring-1 ring-border"
                    aria-label={labels[k] + " personal rating"}
                    value={draft[k] ?? ""}
                    onChange={(e) =>
                      setDraft((old) => ({
                        ...old,
                        [k]: e.target.value === "" ? undefined : Number(e.target.value),
                      }))
                    }
                  >
                    <option value="">Default ({gameRating(game, k, baseline).value})</option>
                    {Array.from({ length: 9 }, (_, i) => 1 + i * 0.5).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button
                  className="min-h-11"
                  onClick={() => {
                    if (save(game, draft)) {
                      setEditing(false);
                      setPersonal(true);
                    }
                  }}
                >
                  Save my ratings
                </Button>
                <Button className="min-h-11" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button
                  className="min-h-11"
                  variant="ghost"
                  onClick={() => {
                    if (save(game, {})) {
                      setDraft({});
                      setEditing(false);
                      setPersonal(false);
                    }
                  }}
                >
                  Reset to GameFinder
                </Button>
              </div>
            </fieldset>
          )}
        </section>
      )}
    </>
  );
}
