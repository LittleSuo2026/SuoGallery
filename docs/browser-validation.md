# Browser acceptance test — 0.1.0

Tested the published [SuoGallery demo](https://littlesuo2026.github.io/SuoGallery/)
on Chrome on 2026-12-25, with the two synthetic repository test PNGs. No real artwork
or personal data was used.

| Workflow | Result |
| --- | --- |
| Import both PNG files using the file picker | 2 of 2 imported; thumbnails rendered with correct dimensions |
| Rename, tag and set review status | Blue-layout renamed, tagged Layout/Blue, changed to Approved |
| Reload | Both images and metadata persisted, Draft 1 / Approved 1 |
| Select and compare | Both images rendered in side-by-side dialog |
| Search | Blue query showed exactly one matching asset of two |
| Export metadata | Local downloaded JSON parsed, 2 asset records |
| Export contact sheet | Local downloaded valid PNG, 776 × 482, 38,030 bytes |

Also ran all 9 Node logic tests and JavaScript syntax checks. This verifies the
listed workflows on the tested browser, not all browsers, formats, or screen sizes.

## Project consistency check

The actual repository passed SuoCheck with 0 mismatches and 0 review items.
In a disposable clone, changing only the JavaScript version from 0.1.0 to 0.1.1
produced three confirmed mismatches (README, changelog, and page version),
one review item (missing README/changelog companion changes), and exit 1.
Restoring the original version returned all checks to 0 with exit 0. This was
an intentionally simulated inconsistency on a disposable copy, not a published
feature release or a modified production application.

# Browser acceptance test — 0.2.1

On 2026-12-25, the published 0.2.1 demo (Pages deployment run 51708359515)
was exercised using the same two synthetic fixtures and the existing 0.1.0
library. A first 0.2.0 reload exposed stale cached JavaScript; versioned asset
URLs in 0.2.1 resolved it without clearing existing records.

| Workflow | Actual result |
| --- | --- |
| Reload upgraded app | Version 0.2.1, existing 2 records and review metadata available |
| Download whole-library ZIP | 3,690 bytes; independent ZIP integrity, SHA-256 and original-file byte checks passed for both PNGs |
| Clear synthetic test library | 0 items, restore enabled |
| Restore downloaded ZIP | 2 items restored, including Approved/Draft status and Layout/Blue tags |
| Re-import original blue fixture | 0 imported, 1 exact duplicate skipped, existing metadata preserved |

All 15 Node tests passed. A separate disposable clone passed strict SuoCheck;
changing only the core script URL version to 0.1.0 then produced one confirmed
cache-version mismatch and one advisory review item (exit 1). No private files,
production community data or remote image uploads were used. Only the two test
fixtures and this Chrome environment were exercised; restore remains bounded
and requires an empty library.
