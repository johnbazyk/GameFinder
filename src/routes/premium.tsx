import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FoxAvatar } from "@/components/fox-avatar";
import {
  BILLING,
  billingStatus,
  confirmCheckout,
  startCheckout,
  openBillingPortal,
  type BillingTier,
} from "@/lib/billing";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useAppStore } from "@/lib/store";
import { FREE_VAULT_LIMIT } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePremiumAccess } from "@/lib/use-premium-access";

export const Route = createFileRoute("/premium")({
  validateSearch: (raw: Record<string, unknown>) => ({
    session_id: typeof raw.session_id === "string" ? raw.session_id : "",
  }),
  component: PremiumPage,
});

function PremiumPage() {
  const { session_id: sessionId } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const userId = user?.id;
  const { access, retry: retryEntitlement } = usePremiumAccess();
  const isPremium = access === "premium";
  const [stripe, setStripe] = useState<boolean | null>(null);
  const [subscriptionManagement, setSubscriptionManagement] = useState(false);
  const [prices, setPrices] = useState<Record<BillingTier, boolean>>({
    monthly: false,
    yearly: false,
  });
  const [billingError, setBillingError] = useState<string | null>(null);
  const [busy, setBusy] = useState<BillingTier | "confirm" | "portal" | null>(null);

  useEffect(() => {
    void billingStatus()
      .then((s) => {
        setStripe(s.stripe);
        setSubscriptionManagement(s.subscriptionManagement);
        setPrices(s.prices);
      })
      .catch((error) => {
        setStripe(false);
        setSubscriptionManagement(false);
        setPrices({ monthly: false, yearly: false });
        setBillingError(
          error instanceof Error
            ? error.message
            : "Couldn't verify the Stripe checkout configuration.",
        );
      });
  }, []);

  useEffect(() => {
    if (!sessionId || !userId || !subscriptionManagement) return;
    let active = true;
    setBusy("confirm");
    void confirmCheckout({ data: { sessionId } })
      .then((r) => {
        if (!active) return;
        if (r.ok) {
          useAppStore.setState({ isPremium: true, upgradePrompt: null });
          retryEntitlement();
          toast("GameFinder Premium is on this account.");
          navigate({ to: "/premium", search: { session_id: "" } });
        } else toast("Checkout didn't finish. Try again.");
      })
      .catch((e) => {
        if (active) toast(e instanceof Error ? e.message : "Couldn't confirm");
      })
      .finally(() => {
        if (active) setBusy(null);
      });
    return () => {
      active = false;
    };
  }, [sessionId, userId, navigate, retryEntitlement, subscriptionManagement]);

  async function pay(tier: BillingTier) {
    if (!user) {
      navigate({ to: "/login", search: { next: "/premium" } });
      return;
    }
    setBusy(tier);
    try {
      const r = await startCheckout({ data: { tier, origin: window.location.origin } });
      if (r.ok) {
        window.location.href = r.url;
        return;
      }
      toast(
        r.reason === "not-configured"
          ? "Checkout isn't configured yet."
          : r.reason === "price-mismatch"
            ? "Checkout is disabled because the configured Stripe price doesn't match this plan."
            : r.reason,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't start checkout");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="pb-10">
      <FoxAvatar mood={isPremium ? "celebrate" : "proud"} size="md" />
      <p className="mt-2 text-center text-[11px] font-bold uppercase tracking-[0.16em] text-fox">
        GameFinder Premium
      </p>
      <h1 className="mt-2 text-center font-display text-4xl">
        {isPremium
          ? "You're on Premium"
          : access === "loading"
            ? "Checking your plan…"
            : "More room for game night"}
      </h1>
      <p className="mx-auto mt-3 max-w-sm text-center text-sm text-muted-foreground">
        Find your next game for free. Premium adds more room for your collection, personal ratings,
        rules assistance and score history.
      </p>

      {access === "error" ? (
        <p role="alert" className="mt-5 rounded-card bg-muted p-3 text-sm text-muted-foreground">
          We couldn’t verify this account’s Premium entitlement. Premium features remain locked
          until access can be verified.
          <button
            type="button"
            onClick={retryEntitlement}
            className="ml-2 min-h-11 font-semibold text-sky"
          >
            Try again
          </button>
        </p>
      ) : null}

      <section className="mt-6 space-y-2" aria-labelledby="plan-prices">
        <h2 id="plan-prices" className="font-display text-2xl">
          Subscription plans
        </h2>
        {(Object.keys(BILLING) as BillingTier[]).map((id) => {
          const plan = BILLING[id];
          const featured = id === "yearly";
          const available = subscriptionManagement && stripe === true && prices[id];
          return (
            <button
              key={id}
              type="button"
              disabled={busy !== null || !available || access !== "free"}
              onClick={() => (available && access === "free" ? void pay(id) : undefined)}
              className={cn(
                "flex min-h-20 w-full items-center justify-between gap-3 rounded-card px-4 py-4 text-left shadow-card disabled:cursor-not-allowed disabled:opacity-70",
                featured ? "bg-fox text-cream" : "bg-card",
              )}
            >
              <span className="min-w-0">
                <span className="block font-display text-xl">{plan.label}</span>
                <span
                  className={cn(
                    "block text-sm",
                    featured ? "text-cream/80" : "text-muted-foreground",
                  )}
                >
                  {plan.blurb}
                </span>
              </span>
              <span className="shrink-0 font-display text-xl">{plan.price}</span>
            </button>
          );
        })}
        {stripe === null ? (
          <p role="status" className="pt-2 text-sm text-muted-foreground">
            Checking checkout availability…
          </p>
        ) : billingError ? (
          <p role="alert" className="pt-2 text-sm text-berry">
            Checkout availability could not be verified. Purchasing remains disabled.
          </p>
        ) : !subscriptionManagement ? (
          <p className="pt-2 text-sm text-muted-foreground">
            Checkout is disabled until Stripe pricing and subscription management are configured.
          </p>
        ) : stripe === false ? (
          <p className="pt-2 text-sm text-muted-foreground">
            Checkout is not configured yet. Prices are shown for reference; purchasing is disabled.
          </p>
        ) : stripe && (!prices.monthly || !prices.yearly) ? (
          <p className="pt-2 text-sm text-muted-foreground">
            Checkout is disabled for any plan whose Stripe price is missing or does not match the
            approved amount and billing interval.
          </p>
        ) : null}
      </section>

      {isPremium && (
        <section className="mt-6 rounded-card bg-card p-4">
          <h2 className="font-display text-xl">Manage subscription</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage billing, payment details and cancellation through Stripe when subscription
            management is available.
          </p>
          <button
            type="button"
            disabled={!subscriptionManagement || busy !== null}
            className="mt-3 rounded-button bg-muted px-4 py-3 font-semibold disabled:opacity-60"
            onClick={async () => {
              setBusy("portal");
              try {
                const result = await openBillingPortal();
                window.location.href = result.url;
              } catch {
                toast.error("Subscription management is unavailable.");
              } finally {
                setBusy(null);
              }
            }}
          >
            Manage subscription
          </button>
        </section>
      )}
      <section className="mt-8" aria-labelledby="plan-features">
        <h2 id="plan-features" className="font-display text-xl">
          Compare Free and Premium
        </h2>
        <div className="mt-3 overflow-hidden rounded-card bg-card shadow-card">
          <table className="w-full table-fixed text-sm">
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="w-1/2 p-3 text-left">
                  Feature
                </th>
                <th scope="col" className="p-2">
                  Free
                </th>
                <th scope="col" className="p-2">
                  Premium
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                ["Find a Game, Surprise Me & Discover", "Included", "Included"],
                ["Vault capacity", String(FREE_VAULT_LIMIT), "Unlimited"],
                ["Scan Games", "Included", "Included"],
                ["Ads", "Banner", "None"],
                ["Exact-score filters", "—", "Included"],
                ["Personal game ratings*", "—", "Included"],
                ["Teach Me & Ask Finn", "—", "Included"],
                ["Scorecards & win history", "—", "Included"],
              ].map(([feature, free, premium]) => (
                <tr key={feature}>
                  <th scope="row" className="p-3 text-left font-medium">
                    {feature}
                  </th>
                  <td className="p-2 text-center">{free}</td>
                  <td className="p-2 text-center font-semibold">{premium}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          *Personal ratings are available for supported games and do not change the shared
          GameFinder ratings.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Win history includes lifetime, game and circle standings. Previously saved records are
          retained when Premium ends.
        </p>
      </section>

      <Link to="/profile" className="mt-6 inline-block text-sm font-semibold text-sky">
        Back to you
      </Link>
    </div>
  );
}
