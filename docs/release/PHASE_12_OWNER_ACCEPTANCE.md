# GameFinder Phase 12 — Owner acceptance checklist

Local development candidate. Use an isolated test account and non-sensitive sample photos; do not enter payment details. Verify Free and Premium using the development-only Profile subscription controls. Return the control to its original setting afterward. Record Pass, Fail or Deferred for each item. Report the device, page and expected/actual behavior for failures.

| # | Area | Acceptance check | Result |
|---|---|---|---|
| 1 | Home | Finn artwork, two actions only, Find a Game and Surprise Me; no layout regressions | |
| 2 | Surprise Me | Empty Vault guidance; owned random pick; View Game, reroll and close; Premium teaching separately gated | |
| 3 | Find wizard | Four original pills; player picker 1–13+; age, time, six vibes; Skip works; no numeric vibe scores | |
| 4 | Search progress | Loading uses real completed stages; questionnaire pills remain separate | |
| 5 | Results | Up to three eligible owned and three unowned games; reasons; no repeats on Sniff Again; clear exhaustion and no-owned fallback | |
| 6 | Discover | Three unowned picks when eligible; curated fallback; Browse Catalog/View All Matches; no redundant Ask Finn shortcut | |
| 7 | Vault | Manual search, Wishlist transfer, ownership removal confirmation; 50 Free limit, Premium expansion | |
| 8 | Scanner | Unified single/multiple-photo workflow; Finn visible; progress, review, manual fallback; no automatic additions; recognition accuracy pending independent BGG gate | |
| 9 | Game details | Canonical seven-dimension chart; three unowned similar games when eligible; correct title and ownership; Premium personal edits separate | |
| 10 | Teach Me / Ask Finn | Five chapters where supported, readable rules, optional audio and question interface; no invented rules; unavailable guidance honest; live provider verification deferred | |
| 11 | Players Tonight | Add/select saved players, clear selection, use actual player count in Find, persistent roster | |
| 12 | Scores and history | Lifetime, specific game, circle and exact lineup; valid score entry; retained history after reload/downgrade | |
| 13 | Profile & settings | Name/color persistence; dark mode, haptics; recently played; account isolation | |
| 14 | Free/Premium | One Free banner, no Premium banner; $4.99 monthly and $44.99 annual; correct locks; downgrade preserves data; checkout disabled | |
| 15 | Physical layout | Phone and tablet portrait/landscape; desktop; keyboard and touch, no clipping; verify owner-requested no-pinch behavior on physical devices | |

Remaining independent gates: real PostgreSQL CI, production runtime/configuration, external Finn responses/voice, BGG permissions and expanded catalog scan accuracy, physical device/browser accessibility, production payment integration. Owner-requested in-app pinch suppression is implemented and passed emulated Chrome gestures with a positive control; physical iOS/Android verification and accessibility review remain open. Browser/OS accessibility overrides are outside application control.

Acceptance requires actual owner review. This document is not a release or deployment authorization.

## Owner approval — November 28, 2026

The owner explicitly approved all eight interface and functional acceptance groups for the Phase 12 local candidate (application commit e45f970b70204552a0dccb00e0ebe6135bf62df2; evidence checkpoint 3e40dc2f7214a1551dd45ea75a05538bd98074b6).

| Acceptance group | Owner decision |
|---|---|
| Home, Finn and Surprise Me | Approved |
| Find a Game and recommendation results | Approved |
| Discover, Vault, Wishlist and scanning | Approved |
| Game details and personal ratings | Approved |
| Teach Me and Ask Finn | Approved |
| Players Tonight, scoreboard and win history | Approved |
| Profile, Settings and subscription controls | Approved |
| Overall appearance, navigation and touch behavior | Approved |

Owner acceptance: **8/8 approved**. This records the owner's explicit product acceptance, not independent execution of every individual test or certification of physical devices, production providers, accessibility compliance, or database integration. The detailed test checklist above remains a reference; no individual unreported device or test result is inferred. GitHub publication, PostgreSQL CI and physical-device/accessibility verification remain open. No waiver of these gates, formal phase lock, commercial launch, or Phase 13 authorization is inferred from the approval.

## Formal lock — November 28, 2026

The owner subsequently authorized the Phase 12 lock and indicated further hands-on review. Local product design and implementation are locked; all eight acceptance groups remain approved. GitHub integration, PostgreSQL CI and independent physical-device/accessibility verification carry forward as mandatory release gates, not completed checks. Additional review may identify defects for a scoped correction; this is not authorization to deploy or enable live services.
