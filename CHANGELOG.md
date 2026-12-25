# Changelog

## [0.2.2]

- Connect the visual workspace to the Qiusuo project home through a visible return link.

## [0.2.1]

- Version static asset URLs to prevent stale cached scripts after site upgrades.

## [0.2.0]

- Export whole-library ZIP backups with original image bytes and review records.
- Restore only to an empty library after bounded archive, checksum, metadata
  and image validation; commit all restored records atomically.
- Skip exact byte-identical imports while preserving existing review details,
  including v0.1.0 records.
- Vendor the pinned MIT fflate 0.8.4 ZIP library; no remote runtime dependency.

## [0.1.0]

- Import local supported images by selection or drag and drop.
- Store images and review metadata in IndexedDB; rename, tag, mark status,
  filter, search, sort, and select assets.
- Compare exactly two assets; export selected or filtered review metadata JSON
  and labeled contact sheet PNG.
- Confirm destructive library operations, handle storage/import errors, and
  provide responsive layouts with keyboard-accessible native controls.
