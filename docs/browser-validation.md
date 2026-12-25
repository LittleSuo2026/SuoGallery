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
