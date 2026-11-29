import { RatingNotice, RatingTargets } from "@/components/rating-controls";
import { APPLICATION_RATING_MODE, selectedTargets } from "@/lib/rating-policy";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, LockKeyhole } from "lucide-react";
import { FinnProcessing } from "@/components/finn-processing";
import { Button } from "@/components/ui/button";
import { VibeGrid } from "@/components/vibe-grid";
import { AgeBands, PlayerPicker, TimeChips, WIZARD_QUESTIONS } from "@/components/wizard-controls";
import { entitledWizard, useAppStore } from "@/lib/store";
import type { TaskProgress } from "@/lib/task-progress";
import { runWizardSteps } from "@/lib/scoring";
import type { VibeId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VIBE_META } from "@/lib/vibes";
import { useFlag } from "@/lib/flags";

export const Route = createFileRoute("/wizard")({
  head: () => ({
    links: [{ rel: "preload", as: "image", href: "/fox/finn-magnifier.webp" }],
  }),
  component: WizardPage,
});

function WizardPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [sniffing, setSniffing] = useState(false);
  const [progress, setProgress] = useState<TaskProgress>();
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(() => () => activeSearch.current?.abort(), []);
  const [advanced, setAdvanced] = useState(false);
  const wizard = useAppStore((s) => s.wizard);
  const setWizard = useAppStore((s) => s.setWizard);
  const setResults = useAppStore((s) => s.setResults);
  const ready = useAppStore((s) => s.entitlementReady);
  const isPremium = useAppStore((s) => s.isPremium);
  const setUpgradePrompt = useAppStore((s) => s.setUpgradePrompt);
  const advancedOn = useFlag("advanced_filters");

  const last = step === WIZARD_QUESTIONS.length - 1;
  const heading = useRef<HTMLHeadingElement>(null);
  const initialStep = useRef(true);
  const invalidTargets = last && ready && isPremium && !selectedTargets(wizard);

  useEffect(() => {
    if (initialStep.current) {
      initialStep.current = false;
      return;
    }
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  async function finish() {
    const state = useAppStore.getState();
    if (!state.entitlementReady || activeSearch.current) return;
    const controller = new AbortController();
    activeSearch.current = controller;
    setSniffing(true);
    setProgress({ completed: 0, total: 4, detail: "Preparing your search" });
    useAppStore.setState({ shownIds: [] });
    setWizard({ ratingSeed: crypto.randomUUID() });
    const { owned, wishlist, plays, vibeWeights, wizard: ctx, recPool } = useAppStore.getState();
    // Yield only to the browser's scheduler, never to an artificial progress timer.
    const paint = () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    try {
      const steps = runWizardSteps(entitledWizard(ctx, state.isPremium), {
        owned: recPool ? recPool.ids : owned,
        wishlist,
        plays,
        vibeWeights,
      });
      await paint();
      for (let next = steps.next(); ; next = steps.next()) {
        if (controller.signal.aborted) return;
        if (next.done) {
          const current = useAppStore.getState();
          if (
            !current.entitlementReady ||
            current.isPremium !== state.isPremium ||
            current.vaultOwnerId !== state.vaultOwnerId
          ) {
            setSniffing(false);
            setProgress(undefined);
            return;
          }
          setResults(next.value);
          void navigate({ to: "/results" });
          return;
        }
        setProgress(next.value);
        // The final completed stage can navigate immediately, no forced dwell.
        if (next.value.completed < next.value.total) await paint();
        if (controller.signal.aborted) return;
      }
    } catch {
      if (!controller.signal.aborted) {
        setSniffing(false);
        setProgress(undefined);
      }
    } finally {
      if (activeSearch.current === controller) activeSearch.current = null;
    }
  }

  function skip() {
    if (step === 0) setWizard({ players: null });
    if (step === 1) setWizard({ ageBand: null });
    if (step === 2) setWizard({ maxTimeMin: null, timeOver60: false });
    if (step === 3) setWizard({ vibes: [], exactTraits: null, ratingTargets: {} });
    if (last) finish();
    else setStep((s) => s + 1);
  }

  function toggleVibe(id: VibeId) {
    const cur = wizard.vibes;
    setWizard({
      vibes: cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id],
    });
  }

  if (sniffing) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center">
        <FinnProcessing title="Sniffing the shelf…" detail={progress?.detail} progress={progress} />
      </div>
    );
  }

  const current = WIZARD_QUESTIONS[step];

  return (
    <div className="flex min-h-[70dvh] flex-col pb-8">
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step === 0 ? navigate({ to: "/" }) : setStep((s) => s - 1))}
          className="grid size-11 place-items-center rounded-button hover:bg-muted"
          aria-label="Back"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div
          className="flex flex-1 justify-center gap-2"
          role="progressbar"
          aria-label="Find a Game progress"
          aria-valuemin={0}
          aria-valuemax={WIZARD_QUESTIONS.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${WIZARD_QUESTIONS.length}`}
        >
          {WIZARD_QUESTIONS.map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === step ? "w-8 bg-fox" : i < step ? "w-4 bg-fox/50" : "w-4 bg-border",
              )}
            />
          ))}
        </div>
        <button
          type="button"
          disabled={last && !ready}
          onClick={skip}
          className="h-11 px-2 text-sm font-semibold text-sky"
        >
          Skip
        </button>
      </div>

      <h1 ref={heading} tabIndex={-1} className="mt-2 font-display text-3xl outline-none">
        {current.title}
      </h1>
      <p className="mt-1 text-muted-foreground">{current.hint}</p>

      <div className="mt-6 flex-1">
        {step === 0 && (
          <PlayerPicker value={wizard.players} onChange={(players) => setWizard({ players })} />
        )}
        {step === 1 && (
          <AgeBands value={wizard.ageBand} onChange={(ageBand) => setWizard({ ageBand })} />
        )}
        {step === 2 && (
          <TimeChips
            value={wizard.maxTimeMin}
            over60={wizard.timeOver60}
            onChange={(maxTimeMin, timeOver60) => setWizard({ maxTimeMin, timeOver60 })}
          />
        )}
        {step === 3 && (
          <div className="space-y-4">
            <VibeGrid selected={wizard.vibes} onToggle={toggleVibe} />
            <RatingNotice />
            {advancedOn ? (
              <div>
                <button
                  type="button"
                  disabled={!ready}
                  aria-expanded={isPremium ? advanced : undefined}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-card bg-card px-3 text-left text-sm font-semibold text-sky ring-1 ring-border"
                  onClick={() => {
                    if (!isPremium) {
                      setUpgradePrompt(
                        "Premium unlocks advanced exact-score filters for each Vibe.",
                      );
                      return;
                    }
                    setAdvanced((v) => !v);
                  }}
                >
                  {isPremium ? "Advanced exact-score filters" : "Premium · Exact-score filters"}
                  {isPremium ? (
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0 transition-transform",
                        advanced && "rotate-180",
                      )}
                    />
                  ) : (
                    <LockKeyhole aria-hidden="true" className="size-4 shrink-0" />
                  )}
                </button>
                {!isPremium ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Set a precise target score for each game vibe with Premium.
                  </p>
                ) : null}
              </div>
            ) : null}
            {advanced && isPremium && APPLICATION_RATING_MODE !== "legacy" ? (
              <RatingTargets context={wizard} onChange={setWizard} />
            ) : advanced && isPremium ? (
              <div className="space-y-3 rounded-card bg-card p-4 ring-1 ring-border">
                <p className="text-sm text-muted-foreground">
                  Target a score from 1–5. Exact matches rank first.
                </p>
                {(Object.keys(VIBE_META) as VibeId[]).map((id) => (
                  <label key={id} className="flex items-center gap-3 text-sm">
                    <span className="w-28 font-semibold">{VIBE_META[id].label}</span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={0.5}
                      value={wizard.exactTraits?.[id] ?? 3}
                      onChange={(e) =>
                        setWizard({
                          exactTraits: {
                            ...(wizard.exactTraits ?? {}),
                            [id]: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-fox"
                    />
                    <span className="w-8 tabular-nums">{wizard.exactTraits?.[id] ?? "—"}</span>
                  </label>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setWizard({ exactTraits: null })}>
                  Clear exact scores
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div className="wizard-next sticky bottom-4 mt-6 rounded-card bg-background/95 py-2 backdrop-blur-sm">
        {invalidTargets && (
          <p role="alert" className="mb-2 text-sm text-foreground">
            Choose valid ratings from 1 to 5 in half-point steps, with minimum no greater than
            maximum.
          </p>
        )}
        <Button
          size="xl"
          disabled={last && (!ready || invalidTargets)}
          className="w-full"
          onClick={() => {
            if (last) finish();
            else setStep((s) => s + 1);
          }}
        >
          {last ? "Sniff it out" : "Next"}
          <ArrowRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}
