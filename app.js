/* SuoGallery local-only UI. Never insert untrusted text as HTML. */
(function () {
  'use strict';
  const C = window.SuoGalleryCore, B = window.SuoGalleryBackup;
  const $ = id => document.getElementById(id);
  const dbName = 'suogallery-local-v1';
  const storeName = 'assets';
  let db = null, assets = [], visibleAssets = [], statusFilter = 'all', editingId = null;
  let busy = false, loading = true;
  const selected = new Set(), urlCache = new Map();
  const statusTitles = { all: 'All assets', draft: 'Drafts', approved: 'Approved', archived: 'Archived' };
  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB is unavailable in this browser.'));
      let request, blocked = false;
      try { request = indexedDB.open(dbName, 1); } catch (e) { reject(e); return; }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName, { keyPath: 'id' });
      };
      request.onerror = () => reject(request.error || new Error('Could not open the local library.'));
      request.onblocked = () => { blocked = true; reject(new Error('Close other SuoGallery tabs and reload to access the local library.')); };
      request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
    });
  }
  function transact(mode, operation) {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('The local library is not ready.'));
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        const request = operation(store);
        request.onsuccess = () => { result = request.result; };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || request.error || new Error('Local database request failed.'));
        tx.onabort = () => reject(tx.error || request.error || new Error('Local database transaction was aborted.'));
      } catch (e) { reject(e); }
    });
  }
  function safeStoredAsset(a) {
    return a && typeof a.id === 'string' && typeof a.name === 'string' && typeof a.originalName === 'string' &&
      ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(a.type) && a.blob instanceof Blob &&
      Array.isArray(a.tags) && a.tags.every(t => typeof t === 'string') && C.STATUSES.includes(a.status) &&
      Number.isFinite(a.createdAt) && Number.isFinite(a.updatedAt) && Number.isFinite(a.width) && Number.isFinite(a.height) &&
      a.width > 0 && a.height > 0 && Number.isFinite(a.size) && a.size >= 0;
  }
  function urlFor(asset) {
    if (!urlCache.has(asset.id)) urlCache.set(asset.id, URL.createObjectURL(asset.blob));
    return urlCache.get(asset.id);
  }
  function releaseUrl(id) {
    if (urlCache.has(id)) { URL.revokeObjectURL(urlCache.get(id)); urlCache.delete(id); }
  }
  function releaseUrls() { for (const id of urlCache.keys()) releaseUrl(id); }
  window.addEventListener('pagehide', event => { if (!event.persisted) releaseUrls(); });

  function displayMessage(message, isError = false) {
    const node = $('status-message');
    node.textContent = message;
    node.classList.toggle('error', isError);
    node.hidden = !message;
  }
  function readableError(error) {
    if (error && error.name === 'QuotaExceededError') return 'Browser storage is full. Export what you need and remove unused images before trying again.';
    if (error && (error.name === 'SecurityError' || error.name === 'InvalidStateError')) return 'The browser blocked local storage. Try a normal browser window on a consistent local address.';
    return error && error.message ? String(error.message) : 'An unexpected local operation failed.';
  }
  function statusPill(status) {
    const type = C.STATUSES.includes(status) ? status : 'draft';
    const node = el('span', 'status-pill ' + type);
    node.append(el('i', 'status-dot ' + type), document.createTextNode(C.statusName(type)));
    return node;
  }
  function updateTagOptions() {
    const current = $('tag-filter').value;
    const tags = new Map();
    for (const asset of assets) for (const tag of asset.tags) {
      if (!tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
    }
    const options = [new Option('All tags', '')];
    const sorted = Array.from(tags.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [key, tag] of sorted) options.push(new Option(tag, key));
    $('tag-filter').replaceChildren(...options);
    if (tags.has(current)) $('tag-filter').value = current;
  }
  function updateStats() {
    const counts = { all: assets.length, draft: 0, approved: 0, archived: 0 };
    let bytes = 0;
    for (const asset of assets) { counts[asset.status]++; bytes += asset.size; }
    for (const type of Object.keys(counts)) {
      $('nav-' + type).textContent = counts[type];
      $('stat-' + type).textContent = counts[type];
    }
    $('storage-size').textContent = C.formatBytes(bytes) + ' in library';
    $('clear-button').disabled = busy || !db || !assets.length;
    $('backup-button').disabled = busy || !db || !assets.length;
    $('restore-button').disabled = busy || !db || !!assets.length;
    $('import-button').disabled = busy || !db;
    $('drop-import').disabled = busy || !db;
  }
  function updateSelection() {
    const ids = new Set(assets.map(asset => asset.id));
    for (const id of selected) if (!ids.has(id)) selected.delete(id);
    const selectedCount = selected.size;
    const hidden = Array.from(selected).filter(id => !visibleAssets.some(a => a.id === id)).length;
    $('selection-bar').hidden = !selectedCount;
    $('selection-count').textContent = selectedCount + ' selected';
    $('selection-hint').textContent = hidden ? hidden + ' outside current filter' : selectedCount === 2 ? 'Ready to compare' : 'Select exactly two to compare';
    $('compare-button').disabled = selectedCount !== 2 || busy;
    $('select-all').disabled = !visibleAssets.length || busy;
    const allVisible = visibleAssets.length > 0 && visibleAssets.every(a => selected.has(a.id));
    $('select-all').textContent = allVisible ? 'Deselect visible' : 'Select visible';
    const scope = C.exportScope(assets, visibleAssets, selected);
    $('metadata-button').disabled = busy || !scope.length;
    $('sheet-button').disabled = busy || !scope.length;
    const scopeLabel = selectedCount ? selectedCount + ' selected image' + (selectedCount === 1 ? '' : 's') : visibleAssets.length + ' visible image' + (visibleAssets.length === 1 ? '' : 's');
    $('metadata-button').title = 'Export metadata for ' + scopeLabel + ' (no image bytes)';
    $('sheet-button').title = 'Export contact sheet for ' + scopeLabel;
  }
  function setCardSelection(card, input, id) {
    input.checked = selected.has(id);
    card.classList.toggle('selected', input.checked);
  }
  function makeCard(asset) {
    const card = el('article', 'asset-card');
    card.dataset.assetId = asset.id;
    const thumbnail = el('button', 'asset-thumbnail checker');
    thumbnail.type = 'button';
    thumbnail.disabled = busy;
    thumbnail.setAttribute('aria-label', 'Review ' + asset.name);
    const image = el('img');
    image.src = urlFor(asset);
    image.alt = asset.name;
    image.loading = 'lazy';
    image.decoding = 'async';
    const action = el('span', 'thumbnail-action', 'Review');
    action.setAttribute('aria-hidden', 'true');
    thumbnail.append(image, action);
    thumbnail.addEventListener('click', () => openEdit(asset.id));
    const content = el('div', 'card-content');
    const top = el('div', 'card-top');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.disabled = busy;
    checkbox.setAttribute('aria-label', 'Select ' + asset.name);
    const name = el('h3', 'card-name', asset.name);
    name.title = asset.name;
    top.append(checkbox, name);
    const meta = el('div', 'card-meta');
    const dimensions = el('span', '', asset.width + ' × ' + asset.height);
    meta.append(dimensions, statusPill(asset.status));
    const tags = el('div', 'card-tags');
    if (asset.tags.length) {
      asset.tags.slice(0, 3).forEach(tag => tags.append(el('span', 'tag', tag)));
      if (asset.tags.length > 3) tags.append(el('span', 'tag', '+' + (asset.tags.length - 3)));
    } else tags.append(el('span', 'no-tags', 'No tags'));
    content.append(top, meta, tags);
    card.append(thumbnail, content);
    setCardSelection(card, checkbox, asset.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(asset.id);
      else selected.delete(asset.id);
      setCardSelection(card, checkbox, asset.id);
      updateSelection();
    });
    return card;
  }
  function render() {
    updateStats();
    updateTagOptions();
    visibleAssets = C.filterAssets(assets, { status: statusFilter, query: $('search-input').value,
      tag: $('tag-filter').value, sort: $('sort-filter').value });
    $('library-title').textContent = statusTitles[statusFilter];
    $('result-count').textContent = loading ? 'Loading local library…' :
      visibleAssets.length + (visibleAssets.length === 1 ? ' image' : ' images') + ' shown · ' + assets.length + ' total';
    for (const btn of $('status-nav').querySelectorAll('[data-status]')) {
      const active = btn.dataset.status === statusFilter;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    $('asset-grid').replaceChildren(...visibleAssets.map(makeCard));
    const empty = $('empty-state');
    empty.hidden = visibleAssets.length > 0;
    if (loading) {
      empty.querySelector('h3').textContent = 'Loading your local library';
      empty.querySelector('p').textContent = 'Checking browser storage…';
    } else if (!db) {
      empty.querySelector('h3').textContent = 'Local storage is unavailable';
      empty.querySelector('p').textContent = 'Reload in a normal browser window, then try importing again.';
    } else if (assets.length === 0) {
      empty.querySelector('h3').textContent = 'Your library is empty';
      empty.querySelector('p').textContent = 'Import your first images to start reviewing them locally.';
    } else {
      empty.querySelector('h3').textContent = 'No matching assets';
      empty.querySelector('p').textContent = 'Change the search, review status or tag filter.';
    }
    updateSelection();
  }
  function setBusy(value) { busy = value; render(); }
  function newId() {
    let id;
    do {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') id = crypto.randomUUID();
      else id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    } while (assets.some(a => a.id === id));
    return id;
  }
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('The file is not a decodable image.'));
      image.src = url;
    });
  }
  async function readAsset(file) {
    if (!file || !file.size) throw new Error('Empty file.');
    if (file.size > C.MAX_FILE_BYTES) throw new Error('File exceeds 30 MB.');
    const type = C.sniffImage(new Uint8Array(await file.slice(0, 20).arrayBuffer()));
    if (!type) throw new Error('Unsupported file (use PNG, JPEG, WebP or GIF).');
    const blob = file.slice(0, file.size, type);
    const url = URL.createObjectURL(blob);
    let width, height;
    try {
      const image = await loadImage(url);
      width = image.naturalWidth; height = image.naturalHeight;
      if (!width || !height || width * height > C.MAX_IMAGE_PIXELS) throw new Error('Invalid image dimensions or more than 64 megapixels.');
    } finally { URL.revokeObjectURL(url); }
    const now = Date.now();
    const originalName = String(file.name || 'Untitled');
    return { id: newId(), originalName, name: C.normalizeName(originalName), tags: [], status: 'draft', createdAt: now, updatedAt: now,
      width, height, size: file.size, type, blob };
  }
  async function importFiles(fileList) {
    if (!db || busy) return;
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true);
    let count = 0, duplicates = 0;
    const errors = [];
    const hashes = new Map();
    try {
      for (let i = 0; i < files.length; i++) {
        displayMessage('Importing ' + (i + 1) + ' of ' + files.length + '…');
        try {
          const asset = await readAsset(files[i]);
          // Hash only equal-size candidates, including old v0.1 records with no hash.
          if (await B.isExactDuplicate(asset, assets, hashes)) { duplicates++; continue; }
          await transact('readwrite', store => store.add(asset));
          assets.push(asset);
          count++;
        } catch (e) {
          errors.push(C.normalizeName(files[i].name, 'File') + ': ' + readableError(e));
          if (e && e.name === 'QuotaExceededError') break;
        }
      }
      if (count) {
        statusFilter = 'all';
        $('search-input').value = '';
        $('tag-filter').value = '';
      }
      const note = count + ' of ' + files.length + ' image' + (files.length === 1 ? '' : 's') + ' imported locally.' + (duplicates ? ' ' + duplicates + ' exact duplicate(s) skipped; existing review details kept.' : '');
      const details = errors.length ? ' ' + errors.slice(0, 3).join(' · ') + (errors.length > 3 ? ' · ' + (errors.length - 3) + ' more error(s).' : '') : '';
      displayMessage(note + details, errors.length > 0);
    } finally { setBusy(false); }
  }

  function openEdit(id) {
    if (busy || !db) return;
    const asset = assets.find(a => a.id === id);
    if (!asset) return;
    editingId = id;
    $('edit-name').value = asset.name;
    $('edit-tags').value = asset.tags.join(', ');
    $('edit-status').value = asset.status;
    $('edit-image').src = urlFor(asset);
    $('edit-image').alt = asset.name;
    $('edit-image-info').textContent = asset.width + ' × ' + asset.height + ' · ' + C.formatBytes(asset.size);
    $('edit-original').textContent = 'Original: ' + asset.originalName;
    $('edit-error').hidden = true;
    $('edit-dialog').showModal();
    $('edit-name').focus();
  }
  function closeEdit() {
    if ($('edit-dialog').open) $('edit-dialog').close();
    editingId = null;
    $('edit-image').removeAttribute('src');
  }
  function editBusy(value) {
    $('edit-save').disabled = value; $('remove-button').disabled = value;
    $('edit-cancel').disabled = value; $('edit-close').disabled = value;
  }
  $('edit-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !db || !editingId) return;
    const old = assets.find(a => a.id === editingId);
    if (!old) return;
    const name = C.normalizeName($('edit-name').value, '');
    if (!name) { $('edit-error').textContent = 'A display name is required.'; $('edit-error').hidden = false; return; }
    const status = $('edit-status').value;
    if (!C.STATUSES.includes(status)) return;
    const updated = { ...old, name, status, tags: C.normalizeTags($('edit-tags').value), updatedAt: Date.now() };
    editBusy(true); setBusy(true);
    try {
      await transact('readwrite', store => store.put(updated));
      assets = assets.map(a => a.id === updated.id ? updated : a);
      closeEdit();
      displayMessage('Saved local review details for ' + updated.name + '.');
    } catch (e) {
      $('edit-error').textContent = readableError(e);
      $('edit-error').hidden = false;
    } finally { editBusy(false); setBusy(false); }
  });
  async function removeEdited() {
    if (busy || !db) return;
    const asset = assets.find(a => a.id === editingId);
    if (!asset || !window.confirm('Remove "' + asset.name + '" from this local library? The source file on your device will not be deleted.')) return;
    editBusy(true); setBusy(true);
    try {
      await transact('readwrite', store => store.delete(asset.id));
      assets = assets.filter(a => a.id !== asset.id); selected.delete(asset.id);
      closeEdit(); releaseUrl(asset.id);
      displayMessage('Removed ' + asset.name + ' from the local library.');
    } catch (e) {
      $('edit-error').textContent = readableError(e); $('edit-error').hidden = false;
    } finally { editBusy(false); setBusy(false); }
  }
  async function clearLibrary() {
    if (busy || !db || !assets.length) return;
    if (!window.confirm('Clear all ' + assets.length + ' images and their review metadata from this browser? This cannot be undone. Source files on your device are not deleted.')) return;
    setBusy(true);
    try {
      await transact('readwrite', store => store.clear());
      releaseUrls(); assets = []; selected.clear();
      statusFilter = 'all'; $('search-input').value = ''; $('tag-filter').value = '';
      displayMessage('Local library cleared.');
    } catch (e) { displayMessage(readableError(e), true); }
    finally { setBusy(false); }
  }

  function openCompare() {
    if (selected.size !== 2 || busy) return;
    const pair = C.exportScope(assets, [], selected);
    if (pair.length !== 2) return;
    const panels = pair.map(asset => {
      const panel = el('article', 'compare-panel');
      const img = el('img', 'checker');
      img.src = urlFor(asset); img.alt = asset.name;
      const details = el('div', 'compare-info');
      details.append(el('h3', '', asset.name), statusPill(asset.status),
        el('p', '', asset.width + ' × ' + asset.height + ' · ' + C.formatBytes(asset.size)),
        el('p', '', asset.tags.length ? asset.tags.join(', ') : 'No tags'));
      panel.append(img, details);
      return panel;
    });
    $('compare-grid').replaceChildren(...panels);
    $('compare-dialog').showModal();
  }
  function dateFile() { return new Date().toISOString().slice(0, 10); }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = el('a');
    anchor.href = url; anchor.download = filename;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function exportBackup() {
    if (busy || !db || !assets.length) return;
    setBusy(true);
    try {
      const records = await transact('readonly', store => store.getAll());
      displayMessage('Preparing whole-library backup…');
      const data = await B.makeBackup(records);
      download(new Blob([data], { type: 'application/zip' }), 'suogallery-backup-' + dateFile() + '.zip');
      displayMessage('Backup downloaded: ' + records.length + ' images and review metadata. Keep the ZIP somewhere safe.');
    } catch (e) { displayMessage('Backup failed: ' + readableError(e), true); }
    finally { setBusy(false); }
  }
  function restoreAtomically(records) {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('Local library is not ready.'));
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let reason;
      tx.oncomplete = resolve;
      tx.onabort = () => reject(reason || tx.error || new Error('Restore aborted; no records were added.'));
      const count = store.count();
      count.onsuccess = () => {
        if (count.result !== 0) { reason = new Error('Restore requires an empty library; existing records were not changed.'); tx.abort(); return; }
        try { for (const record of records) store.add(record); }
        catch (e) { reason = e; tx.abort(); }
      };
    });
  }
  async function restoreBackup(file) {
    if (!file || busy || !db || assets.length) return;
    setBusy(true);
    try {
      if (file.size > B.MAX_ARCHIVE_BYTES) throw new Error('Backup archive exceeds the size limit.');
      displayMessage('Checking backup checksums and image data…');
      const records = await B.parseBackup(new Uint8Array(await file.arrayBuffer()));
      for (const asset of records) {
        const url = URL.createObjectURL(asset.blob);
        try {
          const image = await loadImage(url);
          if (image.naturalWidth !== asset.width || image.naturalHeight !== asset.height) throw new Error('Backup image dimensions do not match.');
        } finally { URL.revokeObjectURL(url); }
      }
      if (!window.confirm('Restore ' + records.length + ' images and their review metadata into this empty library?')) { displayMessage('Restore canceled.'); return; }
      await restoreAtomically(records);
      assets = records; selected.clear(); statusFilter = 'all'; $('search-input').value = ''; $('tag-filter').value = '';
      displayMessage('Restored ' + records.length + ' images with review details.');
    } catch (e) { displayMessage('Restore failed: ' + readableError(e), true); }
    finally { setBusy(false); }
  }
  function currentScope() { return C.exportScope(assets, visibleAssets, selected); }
  function exportMetadata() {
    if (busy) return;
    const scope = currentScope();
    if (!scope.length) return;
    try {
      const data = JSON.stringify(C.metadataDocument(scope), null, 2) + '\n';
      download(new Blob([data], { type: 'application/json' }), 'suogallery-metadata-' + dateFile() + '.json');
      displayMessage('Exported metadata for ' + scope.length + ' image(s). Original image bytes are not included.');
    } catch (e) { displayMessage('Metadata export failed: ' + readableError(e), true); }
  }
  function fittedText(ctx, text, maxWidth) {
    text = String(text);
    if (ctx.measureText(text).width <= maxWidth) return text;
    const chars = Array.from(text);
    while (chars.length && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
    return chars.join('') + '…';
  }
  async function exportSheet() {
    if (busy) return;
    const scope = currentScope();
    if (!scope.length) return;
    if (scope.length > C.MAX_SHEET_IMAGES) {
      displayMessage('Contact sheets support at most ' + C.MAX_SHEET_IMAGES + ' images; narrow your filter or select fewer images.', true);
      return;
    }
    setBusy(true);
    try {
      const layout = C.sheetLayout(scope.length);
      const canvas = document.createElement('canvas'); canvas.width = layout.width; canvas.height = layout.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas export is unavailable.');
      ctx.fillStyle = '#edf2f8'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#162e4b'; ctx.fillRect(0, 0, canvas.width, layout.header + layout.margin - 14);
      ctx.fillStyle = '#e9b85d'; ctx.fillRect(layout.margin, 27, 32, 4);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('SuoGallery contact sheet', layout.margin, 71);
      ctx.fillStyle = '#bccde1'; ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(scope.length + ' assets · ' + dateFile(), layout.margin, 101);
      for (let i = 0; i < scope.length; i++) {
        const asset = scope[i]; displayMessage('Preparing contact sheet: ' + (i + 1) + ' of ' + scope.length + '…');
        const x = layout.margin + (i % layout.columns) * (layout.cellWidth + layout.gap);
        const y = layout.margin + layout.header + Math.floor(i / layout.columns) * (layout.cellHeight + layout.gap);
        ctx.fillStyle = '#fff'; ctx.fillRect(x, y, layout.cellWidth, layout.cellHeight);
        ctx.fillStyle = '#e8edf5'; ctx.fillRect(x + 10, y + 10, layout.cellWidth - 20, 205);
        const image = await loadImage(urlFor(asset));
        const rect = C.containRect(image.naturalWidth, image.naturalHeight, layout.cellWidth - 20, 205);
        ctx.drawImage(image, x + 10 + rect.x, y + 10 + rect.y, rect.width, rect.height);
        ctx.fillStyle = '#233b58'; ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(fittedText(ctx, asset.name, layout.cellWidth - 26), x + 13, y + 240);
        ctx.fillStyle = '#5c748d'; ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(C.statusName(asset.status) + ' · ' + asset.width + ' × ' + asset.height, x + 13, y + 263);
      }
      ctx.fillStyle = '#6f859e'; ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(fittedText(ctx, 'Created locally with SuoGallery · GIFs are represented by a single frame.', canvas.width - layout.margin * 2), layout.margin, canvas.height - 24);
      const png = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode PNG.')), 'image/png'));
      download(png, 'suogallery-contact-sheet-' + dateFile() + '.png');
      displayMessage('Exported a contact sheet for ' + scope.length + ' image(s).');
    } catch (e) { displayMessage('Contact sheet export failed: ' + readableError(e), true); }
    finally { setBusy(false); }
  }

  function pickImages() { if (db && !busy) $('file-input').click(); }
  $('import-button').addEventListener('click', pickImages);
  $('drop-import').addEventListener('click', pickImages);
  $('file-input').addEventListener('change', event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    void importFiles(files);
  });
  const dropzone = $('dropzone');
  function hasFiles(event) { return Array.from(event.dataTransfer ? event.dataTransfer.types : []).includes('Files'); }
  document.addEventListener('dragover', event => { if (hasFiles(event)) event.preventDefault(); });
  document.addEventListener('drop', event => { if (hasFiles(event)) event.preventDefault(); });
  dropzone.addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault(); if (!busy && db) dropzone.classList.add('dragging');
    if (event.dataTransfer) event.dataTransfer.dropEffect = busy || !db ? 'none' : 'copy';
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));
  dropzone.addEventListener('drop', event => {
    event.preventDefault(); dropzone.classList.remove('dragging');
    if (event.dataTransfer) void importFiles(event.dataTransfer.files);
  });
  $('status-nav').addEventListener('click', event => {
    const button = event.target.closest('button[data-status]');
    if (!button) return;
    statusFilter = button.dataset.status; render();
  });
  $('search-input').addEventListener('input', render);
  $('tag-filter').addEventListener('change', render);
  $('sort-filter').addEventListener('change', render);
  $('select-all').addEventListener('click', () => {
    const all = visibleAssets.length > 0 && visibleAssets.every(a => selected.has(a.id));
    visibleAssets.forEach(a => all ? selected.delete(a.id) : selected.add(a.id));
    for (const card of $('asset-grid').children) setCardSelection(card, card.querySelector('input'), card.dataset.assetId);
    updateSelection();
  });
  $('clear-selection').addEventListener('click', () => {
    selected.clear();
    for (const card of $('asset-grid').children) setCardSelection(card, card.querySelector('input'), card.dataset.assetId);
    updateSelection();
  });
  $('backup-button').addEventListener('click', () => void exportBackup());
  $('restore-button').addEventListener('click', () => { if (!busy && db && !assets.length) $('backup-input').click(); });
  $('backup-input').addEventListener('change', event => {
    const file = event.target.files[0]; event.target.value = ''; void restoreBackup(file);
  });
  $('clear-button').addEventListener('click', () => void clearLibrary());
  $('compare-button').addEventListener('click', openCompare);
  $('compare-close').addEventListener('click', () => $('compare-dialog').close());
  $('compare-done').addEventListener('click', () => $('compare-dialog').close());
  $('compare-dialog').addEventListener('close', () => $('compare-grid').replaceChildren());
  $('edit-close').addEventListener('click', closeEdit);
  $('edit-cancel').addEventListener('click', closeEdit);
  $('edit-dialog').addEventListener('close', () => { if (!$('edit-dialog').open) { editingId = null; $('edit-image').removeAttribute('src'); } });
  $('edit-dialog').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  $('remove-button').addEventListener('click', () => void removeEdited());
  $('metadata-button').addEventListener('click', exportMetadata);
  $('sheet-button').addEventListener('click', () => void exportSheet());

  async function initialize() {
    render();
    try {
      db = await openDatabase();
      db.onversionchange = () => {
        db.close(); db = null;
        displayMessage('The database changed in another tab. Reload to continue.', true); render();
      };
      const storedAssets = await transact('readonly', store => store.getAll());
      assets = storedAssets.filter(safeStoredAsset);
      if (storedAssets.length !== assets.length) displayMessage('Some local records were malformed and are not shown.', true);
    } catch (e) {
      if (db) db.close(); db = null;
      displayMessage(readableError(e), true);
    } finally { loading = false; render(); }
  }
  $('version').textContent = C.VERSION;
  void initialize();
}());
