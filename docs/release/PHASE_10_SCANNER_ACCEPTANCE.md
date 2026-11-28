# Phase 10 scanner reliability — candidate acceptance protocol

Baseline: Phase 09.1, commit 56a25dbec8cd8ee2f6a34416efa538c845a5639f.

## Governing rules
- Recognition is local by default. No scan photo saved to the Vault, retained for training, or repurposed. Remote visual recognition stays disabled unless separately authorized, with consent and retention/rights review.
- Every result requires explicit user selection and confirmation; no automatic selection even with a high provider score. Bulk selection only for catalog matches. Possible expansions require manual verification.
- Local OCR uses all four quarter turns first, early contrast, title bands, overlapping shelf regions, diagonal deskew, and remaining contrast views. Full passes bounded to 1800px, source available for region detail. Cancellation unwinds temporary images.
- Native barcode and printed GTIN OCR require checksum-valid, authorized edition-specific references. No approved mappings currently exist. Do not infer identity from unmapped codes.
- No high-confidence classification until calibrated on independent real photos. OCR and native/printed barcode are not automatically independent evidence.
- An explicit expansion or longer distinct edition blocks the base title for that photograph. A shelf with both may need a separate close-up. Conservative review candidates are not guaranteed correct.

## Controlled results
Original 8 synthetic browser scenarios passed. Revised 12 synthetic browser scenarios passed (before final full-image sizing improvement); targeted tests 20/20 after final improvements. Synthetic labels are not game packaging and cannot establish production recall or precision.

## Physical-device pilot (owner test, no photo retention)
Use the private owner preview with remote scanning disabled. Use actual photos, not screenshots of generated labels. Keep the Vault intact. Record expected catalog titles/editions BEFORE scanning; do not add results until recorded. Count already-owned detections as recognized. Only count the exact catalog identity as correct, not a similar edition, unknown custom row, or manual search result. A correct item is counted once per photo. Record every proposed identity, including incorrect ones and unknowns. Repeat images are separate trials, not distinct games. Do not stop early unless explicitly testing cancellation. Record elapsed time until review, whether timed out, and device/browser. Do not retain photos or raw OCR text in the benchmark log; share only title names/counts and timings.
1. Five single boxes: Catan, Codenames, Splendor, Carcassonne, and another in-catalog title. Substitute only if title not owned.
2. Rotate the actual image of Splendor and Carcassonne through 0/90/180/270 degrees (the pixels must be rotated, not merely the phone UI). Record each separately.
3. Two shelf photos: 5–10 legible in-catalog titles each, one mixed orientation. List expected titles first.
4. A difficult close-up, a glare/partial title trial, a non-game negative photo, and an expansion or alternate edition if available.
5. Multiple photos in one import, repeat an identical game in another photo, verify deduplication and unselected new rows. Verify no additions before confirmation, and owned titles not selectable.
6. Cancel during reading; reopen scanner and process another photo. Verify no stale results. Try invalid/unreadable input if available; manual search must remain usable.
7. Report each trial: trial ID | expected titles | detected titles (including unknowns) | elapsed seconds | timeout/cancel | notes. Report only results, not photos. Owner pilot is diagnostic, not release certification.

## Release benchmark proposal (not achieved)
Freeze the build and assemble independent, representative cases with pre-registered ground truth; at least 100 single-game trials across >=30 titles, >=30 shelf photos with >=200 total visible in-catalog instances, all four orientations, varied lighting, spines, editions, negatives. No tuning on holdout; separate development and validation trials. Include different physical devices and packaging, report conditions and confidence intervals. Count missed eligible identities as FN, incorrect catalog identities as FP, and exact identities as TP; unknown suggestions recorded separately, not correct matches. Recall = TP/(TP+FN), precision = TP/(TP+FP). Report single and shelf recall separately. Proposed targets >=95% single recall, >=90% shelf recall, >=99% high-confidence precision on actual high-confidence predictions; if no high-confidence predictions, metric is unmeasured (not 100%). No automatic additions; no retained scan images. Report median and p90 duration and timeout rate; speed target not yet owner-approved. Expanded catalog needs a separate scale test.
Barcode coverage and external visual provider rights remain open release dependencies. Pilot failures require remediation or explicit limited-beta scope; do not mark production scanner reliable from synthetic success.

## Pilot integration verification
TypeScript passed. Standard regression suite 462 passed, zero failures, 11 PostgreSQL checks skipped locally pending CI. Beta production build passed. Seven new unit tests; 20 targeted scanner tests passed. Twelve expanded synthetic OCR scenarios passed before the final image-sizing and printed GTIN enhancements; final targeted verification includes those enhancements. Controlled timings did not show a speed improvement; phone performance remains unmeasured. Candidate is ready for private owner pilot only, not scanner release certification.
