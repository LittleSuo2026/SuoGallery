/* SuoGallery pure data and export helpers. Shared by browser and Node tests. */
(function (global) {
  'use strict';
  const VERSION = '0.2.1';
  const STATUSES = ['draft', 'approved', 'archived'];
  const names = { draft: 'Draft', approved: 'Approved', archived: 'Archived' };
  const MAX_FILE_BYTES = 30 * 1024 * 1024;
  const MAX_IMAGE_PIXELS = 64 * 1000 * 1000;
  const MAX_SHEET_IMAGES = 72;
  function statusName(value) { return names[value] || names.draft; }
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return Math.round(bytes) + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function normalizeName(value, fallback = 'Untitled') {
    const clean = String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return Array.from(clean || fallback).slice(0, 100).join('');
  }
  function normalizeTags(value) {
    let parts = Array.isArray(value) ? value : String(value || '').split(',');
    const seen = new Set();
    const result = [];
    for (const part of parts) {
      const tag = Array.from(String(part).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ')).slice(0, 32).join('');
      const key = tag.toLowerCase();
      if (tag && !seen.has(key)) { seen.add(key); result.push(tag); }
      if (result.length === 12) break;
    }
    return result;
  }
  function sniffImage(bytes) {
    const match = (start, values) => bytes.length >= start + values.length && values.every((v, i) => bytes[start + i] === v);
    if (match(0, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png';
    if (match(0, [255, 216, 255])) return 'image/jpeg';
    if (match(0, [71, 73, 70, 56]) && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97) return 'image/gif';
    if (match(0, [82, 73, 70, 70]) && match(8, [87, 69, 66, 80])) return 'image/webp';
    return null;
  }
  function assetTags(asset) { return Array.isArray(asset.tags) ? asset.tags : []; }
  function filterAssets(assets, { status = 'all', query = '', tag = '', sort = 'newest' } = {}) {
    const terms = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = assets.filter(asset => {
      if (status !== 'all' && asset.status !== status) return false;
      if (tag && !assetTags(asset).some(t => t.toLowerCase() === tag.toLowerCase())) return false;
      const hay = [asset.name, asset.originalName, ...assetTags(asset)].join(' ').toLowerCase();
      return terms.every(term => hay.includes(term));
    });
    const key = a => String(a.id);
    const cmpText = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    const cmpId = (a, b) => cmpText(key(a), key(b));
    filtered.sort((a, b) => {
      if (sort === 'name') return cmpText(a.name, b.name) || cmpId(a, b);
      if (sort === 'oldest') return a.createdAt - b.createdAt || cmpId(a, b);
      if (sort === 'largest') return b.size - a.size || cmpId(a, b);
      return b.createdAt - a.createdAt || cmpId(a, b);
    });
    return filtered;
  }
  function exportScope(assets, filtered, selectedIds) {
    const selected = new Set(selectedIds);
    if (selected.size) {
      const byId = new Map(assets.map(a => [a.id, a]));
      return Array.from(selected).map(id => byId.get(id)).filter(Boolean);
    }
    return filtered.slice();
  }
  function metadataDocument(assets, exportedAt = new Date().toISOString()) {
    return { format: 'suogallery-metadata', schemaVersion: 1, appVersion: VERSION, exportedAt,
      note: 'Metadata only; original image bytes are not included.',
      assets: assets.map(a => ({ id: a.id, name: a.name, originalName: a.originalName, tags: assetTags(a).slice(),
        status: a.status, width: a.width, height: a.height, size: a.size, type: a.type,
        createdAt: new Date(a.createdAt).toISOString(), updatedAt: new Date(a.updatedAt || a.createdAt).toISOString() })) };
  }
  function sheetLayout(count) {
    if (!Number.isInteger(count) || count < 1 || count > MAX_SHEET_IMAGES) throw new RangeError('Select between 1 and ' + MAX_SHEET_IMAGES + ' images.');
    const columns = Math.min(count, 4), rows = Math.ceil(count / columns);
    const cellWidth = 340, cellHeight = 284, gap = 24, margin = 36, header = 98, footer = 28;
    const width = margin * 2 + columns * cellWidth + (columns - 1) * gap;
    const height = margin * 2 + header + rows * cellHeight + (rows - 1) * gap + footer;
    return { columns, rows, width, height, cellWidth, cellHeight, gap, margin, header, footer };
  }
  function containRect(sourceWidth, sourceHeight, width, height) {
    if (![sourceWidth, sourceHeight, width, height].every(v => Number.isFinite(v) && v > 0)) throw new RangeError('Image dimensions must be positive.');
    const scale = Math.min(width / sourceWidth, height / sourceHeight);
    return { x: (width - sourceWidth * scale) / 2, y: (height - sourceHeight * scale) / 2,
      width: sourceWidth * scale, height: sourceHeight * scale };
  }
  const api = { VERSION, STATUSES, MAX_FILE_BYTES, MAX_IMAGE_PIXELS, MAX_SHEET_IMAGES, statusName, formatBytes, normalizeName,
    normalizeTags, sniffImage, filterAssets, exportScope, metadataDocument, sheetLayout, containRect };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.SuoGalleryCore = Object.freeze(api);
}(typeof globalThis !== 'undefined' ? globalThis : this));
