# SuoGallery

Current version: 0.1.0

**[Live demo](https://littlesuo2026.github.io/SuoGallery/)** · [Browser and consistency acceptance evidence](docs/browser-validation.md).

For sensitive assets, prefer running locally on a dedicated browser origin. The public Pages demo shares its browser origin with other project pages on this GitHub account; browser local storage is not a security vault or a permanent backup.

A lightweight, dependency-free visual review board. Import images into a local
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

There are no runtime dependencies, external URLs requested by the app,
analytics, accounts, uploads, or backend. The app runs locally after the page
loads; it is not an offline-cached PWA when loaded from a remote host.
Modern browser support for JavaScript, IndexedDB, Blob, Canvas and dialog
elements is required.

## Review workflow

1. Import several PNG, JPEG, WebP or GIF images with **Browse files** or drop them
   onto the import zone. Newly imported items are drafts.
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
This release does not import metadata JSON or synchronize libraries between
devices. No image data is sent outside the browser. The app checks supported
image signatures before decoding and displays names/tags as text, not HTML.

## Tests and sample files

```sh
node --test tests/core.test.cjs
node --check core.js
node --check app.js
```

Two synthetic geometric PNG fixtures in `tests/fixtures/` are included solely
for manually trying the import/compare/export workflow; they contain no private
or sourced imagery. No build step is necessary.

MIT licensed.

## Project consistency

The optional `suocheck.json` rules are checked with
[SuoCheck](https://github.com/LittleSuo2026/SuoCheck). They compare the version
in the source, page, README and changelog, and create a review checklist when
user-facing JavaScript or markup changes. From the SuoCheck checkout:

```sh
python -m suocheck --root /path/to/SuoGallery --strict
```

SuoGallery itself has no dependency on SuoCheck.
