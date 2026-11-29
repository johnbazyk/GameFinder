# Phase 11 — Catalog and scoring integrity

Local acceptance candidate, 2026-11-28. Stacked on Phase 10.2 local commit 972597635aa3c7fa88044dcb960512293edfdaf7; combined integration base is the authoritative Phase 10.1 commit 957eaddfa41e9318bfe75d077467c0a8f6944d8e. Phase 10 remains deferred, not accepted for physical scanner reliability.

## Governing invariants

- Preserve version 0.4-design, seven equally weighted dimensions, six Find Vibes, eleven distinct assessment keys and all 99 anchors. No existing assessments changed. Values 1–5 in half steps; greater magnitude is not quality.
- Find keeps hard player, age, maximum time and advanced targets; ordinary Vibes rank full matches before smallest combined shortfall, then seeded variety. Discover uses same shortfall ordering for separately identified alternatives. Unknown ordinary assessments rank behind fully assessed alternatives in beta; reviewed-only requires evidence.
- At most three owned and three unowned Find results; three unowned Discover and Similar recommendations. Explicit retrieval remains separate. No change to ownership, pricing, or canonical scores.
- Rating identity index matches exact ID and title, rejects duplicate assessment identities; synthetic 200,000-record lookup test is not an end-to-end load benchmark.
- Evidence URLs and scope must be valid; malformed inputs fail closed. Existing 143 authored records/142 visible remain provisional, including unresolved legacy ID and alias issues. No BGG import or ID migration authorized.
- Rules-based explanations on Find, Discover and details; missing evidence cannot produce a fabricated explanation. Similarity uses seven dimensions equally and four nonshared Vibes as tiebreaker; missing facts do not imply perfect similarity.
- Advanced result access requires current entitlement; downgrade hides cached advanced results and details context. Exact targets displayed in results. Free saved advanced filters are not applied.
- Personal seven-axis edits use same scale, isolated by local account and assessment version/identity/edition/mode. Original canonical assessment remains unchanged. Premium-only access and editing, reset supported, preserved on downgrade. Device-local only; no cloud sync, no recommendation influence yet, no change to canonical shared scores. Local account separation is not encryption or a server-side access boundary.
- Display labels Social Interaction and Resource Management, split into two lines; direct browsing uses canonical baseline rather than arbitrary wizard defaults.

## Verification

Final TypeScript passed. Final standard suite 475 passed, 0 failed, 11 PostgreSQL tests skipped (CI required). Final beta build passed. Extended Playwright mobile-emulated Chromium browser suite ALL PASS (capitalization, personal edit, canonical separation, reload, downgrade/restoration/reset, Discover explanations and three-result limits, Similar limit, exact-target chip and cached result downgrade). Earlier failures: inaccessible SVG title, arbitrary default player context, and test-only hidden footer selector; corrected and rerun. Account isolation covered by automated store tests, not authenticated multi-device browser acceptance.

## Remaining gates

Integrated GitHub CI, physical owner acceptance, BGG rights and metadata validation, full catalog performance and independent rating review remain open. Personal ratings are local-device chart adjustments, not synchronized or applied to recommendations. No production release, migration, paid subscription, external data transfer or scanner certification authorized. Featured rotation is still a curated provisional pool, not verified popularity. Existing identity collision and alias mapping intentionally unresolved pending verified data. Future Phase 12 UX; Phase 13 monetization/voice; Phase 14 production readiness; BGG integration and scanner reopening dependent on permissions.

## Integrated acceptance — 2026-11-28

Authoritative GitHub commit 12ba644ea429f359c7a74a98e97f4edf504a1166; tree cff005c9f5d31504751e44db1884ddd99aea3172 matches the locally verified candidate. CI run 46210316740 completed successfully, including typecheck, standard suite and disposable PostgreSQL suite. Owner explicitly passed all ten acceptance checks: capitalization, browsing profiles, Premium personal edits, refresh persistence, reset, Free restrictions, hard/exact targets, Discover explanations and limits, unowned Similar Games limits, unified scanner UI. Phase 11 locked within stated scope. Open limitations above remain open; Phase 10 recognition not accepted. Start Phase 12 without changing locked scoring standards.
