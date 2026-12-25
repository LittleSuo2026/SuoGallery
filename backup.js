/* Portable, bounded ZIP backups using the locally vendored MIT fflate. */
(function (global) {
  'use strict';
  const C = typeof module !== 'undefined' && module.exports ? require('./core.js') : global.SuoGalleryCore;
  const zip = typeof module !== 'undefined' && module.exports ? require('./vendor/fflate.js') : global.fflate;
  const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
  const MAX_RECORDS = 500;
  const MAX_MANIFEST = 2 * 1024 * 1024;
  const MAX_ARCHIVE_BYTES = MAX_BACKUP_BYTES + MAX_MANIFEST + 512 * 1024;
  const MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  function requireCondition(ok, message) { if (!ok) throw new Error(message); }
  async function sha256(bytes) {
    requireCondition(global.crypto && global.crypto.subtle, 'SHA-256 needs a secure browser origin (HTTPS or localhost).');
    return Array.from(new Uint8Array(await global.crypto.subtle.digest('SHA-256', bytes)), v => v.toString(16).padStart(2, '0')).join('');
  }
  async function isExactDuplicate(asset, existing, cache = new Map()) {
    const matches = existing.filter(a => a.size === asset.size);
    if (!matches.length) return false;
    const digest = await sha256(new Uint8Array(await asset.blob.arrayBuffer()));
    for (const candidate of matches) {
      if (!cache.has(candidate.id)) cache.set(candidate.id, await sha256(new Uint8Array(await candidate.blob.arrayBuffer())));
      if (cache.get(candidate.id) === digest) return true;
    }
    cache.set(asset.id, digest);
    return false;
  }
  function validateRecord(a) {
    const text = (s, limit) => typeof s === 'string' && s.length > 0 && s.length <= limit;
    const time = v => Number.isSafeInteger(v) && v >= 0 && v <= 8640000000000000;
    requireCondition(a && typeof a === 'object' && text(a.id, 160) && text(a.name, 200) &&
      text(a.originalName, 1024) && Array.isArray(a.tags) && a.tags.length <= 12 &&
      a.tags.every(t => text(t, 64)) && C.STATUSES.includes(a.status) &&
      MIME.includes(a.type) && Number.isSafeInteger(a.size) && a.size > 0 && a.size <= C.MAX_FILE_BYTES &&
      Number.isSafeInteger(a.width) && Number.isSafeInteger(a.height) && a.width > 0 && a.height > 0 &&
      a.width * a.height <= C.MAX_IMAGE_PIXELS && time(a.createdAt) && time(a.updatedAt),
      'Invalid backup asset metadata.');
    // Copy only explicitly supported fields rather than spreading imported objects.
    return { id: a.id, name: a.name, originalName: a.originalName, tags: a.tags.slice(), status: a.status,
      type: a.type, size: a.size, width: a.width, height: a.height, createdAt: a.createdAt, updatedAt: a.updatedAt };
  }
  async function makeBackup(assets) {
    requireCondition(assets.length > 0 && assets.length <= MAX_RECORDS, 'Backup supports 1–500 assets.');
    requireCondition(assets.reduce((n, a) => n + a.size, 0) <= MAX_BACKUP_BYTES, 'Backup image data exceeds 128 MiB.');
    const entries = Object.create(null), records = [], ids = new Set();
    for (const asset of assets) {
      const a = validateRecord(asset);
      requireCondition(!ids.has(a.id), 'Duplicate backup asset ID.'); ids.add(a.id);
      requireCondition(asset.blob instanceof Blob && asset.blob.size === a.size, 'Stored asset size mismatch.');
      const bytes = new Uint8Array(await asset.blob.arrayBuffer());
      requireCondition(C.sniffImage(bytes) === a.type, 'Stored asset media type mismatch.');
      const path = 'images/' + records.length;
      records.push({ ...a, path, sha256: await sha256(bytes) });
      entries[path] = bytes;
    }
    entries['manifest.json'] = new TextEncoder().encode(JSON.stringify({
      format: 'suogallery-backup', schemaVersion: 1, appVersion: C.VERSION,
      exportedAt: new Date().toISOString(), assets: records
    }));
    requireCondition(entries['manifest.json'].length <= MAX_MANIFEST, 'Backup metadata exceeds 2 MiB.');
    return zip.zipSync(entries, { level: 0 });
  }
  async function parseBackup(bytes) {
    requireCondition(bytes instanceof Uint8Array && bytes.length >= 22 && bytes.length <= MAX_ARCHIVE_BYTES, 'Invalid ZIP or archive exceeds size limit.');
    const seen = new Set();
    let total = 0;
    const entries = zip.unzipSync(bytes, { filter(entry) {
      requireCondition(entry.name === 'manifest.json' || /^images\/(0|[1-9]\d{0,2})$/.test(entry.name), 'Unexpected archive entry.');
      requireCondition(!seen.has(entry.name) && seen.size < MAX_RECORDS + 1, 'Duplicate or excessive archive entries.');
      seen.add(entry.name);
      // SuoGallery backups use uncompressed entries. Reject arbitrary compressed data
      // to avoid decompression bombs; bound each entry and cumulative output.
      const limit = entry.name === 'manifest.json' ? MAX_MANIFEST : C.MAX_FILE_BYTES;
      requireCondition(entry.compression === 0 && entry.size === entry.originalSize && entry.size > 0 && entry.size <= limit, 'Unsupported or oversized archive entry.');
      total += entry.size;
      requireCondition(total <= MAX_BACKUP_BYTES + MAX_MANIFEST, 'Archive expands beyond the backup limit.');
      return true;
    } });
    requireCondition(entries['manifest.json'], 'Missing backup manifest.');
    const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(entries['manifest.json']));
    requireCondition(manifest && manifest.format === 'suogallery-backup' && manifest.schemaVersion === 1 &&
      Array.isArray(manifest.assets) && manifest.assets.length > 0 && manifest.assets.length <= MAX_RECORDS &&
      seen.size === manifest.assets.length + 1, 'Unsupported or inconsistent backup manifest.');
    const ids = new Set(), assets = [];
    let imageBytes = 0;
    for (let i = 0; i < manifest.assets.length; i++) {
      const record = manifest.assets[i], a = validateRecord(record), path = 'images/' + i;
      requireCondition(!ids.has(a.id), 'Duplicate backup asset ID.'); ids.add(a.id);
      const data = entries[path];
      requireCondition(record.path === path && data && data.length === a.size && C.sniffImage(data) === a.type &&
        typeof record.sha256 === 'string' && /^[a-f0-9]{64}$/.test(record.sha256), 'Missing or invalid backup image.');
      imageBytes += data.length;
      requireCondition(imageBytes <= MAX_BACKUP_BYTES, 'Backup image data exceeds 128 MiB.');
      requireCondition(await sha256(data) === record.sha256, 'Backup image checksum mismatch.');
      assets.push({ ...a, blob: new Blob([data], { type: a.type }), sha256: record.sha256 });
    }
    return assets;
  }
  const api = { sha256, isExactDuplicate, makeBackup, parseBackup, MAX_ARCHIVE_BYTES, MAX_BACKUP_BYTES, MAX_RECORDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.SuoGalleryBackup = Object.freeze(api);
}(typeof globalThis !== 'undefined' ? globalThis : this));
