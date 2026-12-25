# SuoGallery

Current version: 0.2.2

**[Live demo](https://littlesuo2026.github.io/SuoGallery/)** · [Qiusuo project home](https://littlesuo2026.github.io/#projects) · [Browser and consistency acceptance evidence](docs/browser-validation.md).

For sensitive assets, prefer running locally on a dedicated browser origin. The public Pages demo shares its browser origin with other project pages on this GitHub account; browser local storage is not a security vault or a permanent backup.

A lightweight, static visual review board. Import images into a local
browser library, organize review status and tags, select two images for a visual
comparison, and export a record of your work.

SuoGallery is intentionally narrower than a full photo manager or digital asset
manager. Tools such as [digiKam Light Table](https://docs.digikam.org/en/light_table/lighttable_overview.html)
and [SnapSortr](https://github.com/axshae/snapsortr) provide image comparison and
curation workflows. This project focuses on a compact, local-first review board
with portable metadata and contact sheets.

## Start locally

Open `index.html` in a modern browser. Local-file IndexedDB behavior varies by
browser, so the recommended way to keep a consistent library origin is to serve
this directory using your operating system's local loopback address. For example,
with Python installed:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000/` in the same browser/profile each time.

There are no installation steps, external URLs requested by the app,
analytics, accounts, uploads, or backend. The app runs locally after the page
loads; it is not an offline-cached PWA when loaded from a remote host.
Modern browser support for JavaScript, IndexedDB, Blob, Canvas and dialog
elements is required. SHA-256 operations use Web Crypto on a secure origin (HTTPS or localhost).

## Review workflow

1. Import several PNG, JPEG, WebP or GIF images with **Browse files** or drop them
   onto the import zone. Newly imported items are drafts. Exact byte-identical duplicates are skipped (including older library records); existing review metadata is preserved. This is not visual-similarity detection.
2. Open a thumbnail to rename an item, add comma-separated tags and set its
   review status to Draft, Approved or Archived. Use the sidebar, search,
   tag filter and sort controls to locate assets.
3. Select two cards using their checkboxes and click **Compare two** to view
   the original aspect ratios side by side.
4. Export metadata as JSON or the contact sheet as a PNG. With any selection,
   exports use the complete selection (including items hidden by filters);
   otherwise exports use the currently filtered and sorted results.
   Contact sheets include image labels, status and dimensions; GIFs are
   represented by a single rendered frame. Limit contact-sheet selections to 72
   items. Individual imports are limited to 30 MiB and 64 megapixels.

## Storage and safety

Image copies (blobs) and review records are stored in IndexedDB, scoped to the
browser origin/profile. Renaming changes metadata only; originals on your
device are never modified or deleted. Remove and Clear library require
confirmation. Browser storage is subject to quota and clearing/eviction, so keep
your original image files and important exported contact sheets.

Metadata JSON is a portable review record, **not a backup of image bytes**.
Use **Back up whole library** in the sidebar for a portable ZIP containing all
original image bytes, statuses, names, tags, dimensions and timestamps. Unlike
the selection-based exports, it includes every stored asset. Keep the ZIP
outside browser storage. The archive is unencrypted and should be treated as
private. Limit: 500 images and 128 MiB of image data per backup.

To restore, choose **Restore backup (empty library)** in a fresh, empty local
library. The app verifies archive structure, supported image signatures,
SHA-256 image checksums, metadata and decoded image dimensions before writing;
all records are committed in one transaction or none are saved. A nonempty
library is never overwritten or merged. Backups use uncompressed ZIP entries
and a versioned manifest; arbitrary ZIP archives and metadata JSON alone are
not supported. Image checksums detect accidental corruption, not authenticity.
Existing v0.1.0 IndexedDB libraries remain compatible. No synchronization
between devices is performed. No image data is sent outside the browser. The app checks supported
image signatures before decoding and displays names/tags as text, not HTML.

## Tests and sample files

```sh
node --test tests/*.test.cjs
node --check core.js
node --check app.js
node --check backup.js
```

Two synthetic geometric PNG fixtures in `tests/fixtures/` are included solely
for manually trying the import/compare/export workflow; they contain no private
or sourced imagery. No build step is necessary. Static asset URLs use explicit version queries so
updated pages do not rely on stale browser-cached scripts.

MIT licensed.

### Reused foundations

- [SnapSortr](https://github.com/axshae/snapsortr) demonstrates local curation with ZIP export; [Hydrus](https://github.com/hydrusnetwork/hydrus/blob/master/docs/getting_started_importing.md) demonstrates exact duplicate prevention. Their applications are not embedded or copied.
- [fflate 0.8.4](https://github.com/101arrowz/fflate) (MIT) supplies ZIP encoding and decoding. The unmodified UMD build is vendored at `vendor/fflate.js` with its original license. No CDN or package installation is needed. Package provenance: npm `fflate@0.8.4`; SHA-512 integrity `31zLjOeUJqsPvFbeH42HtJbWsD1yuoqmx8qkBr34rC7FbWbN8R8wdFydoXLcT2zM+LjOdXZxUQ6e7lcub5vuoQ==`.
- Native IndexedDB transactions and Web Crypto SHA-256 provide atomic persistence and byte-identity checks without additional dependencies.

## Project consistency

The optional `suocheck.json` rules are checked with
[SuoCheck](https://github.com/LittleSuo2026/SuoCheck). They compare the version
in the source, page, README and changelog, and create a review checklist when
user-facing JavaScript or markup changes. From the SuoCheck checkout:

```sh
python -m suocheck --root /path/to/SuoGallery --strict
```

SuoGallery itself has no dependency on SuoCheck.
