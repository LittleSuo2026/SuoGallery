'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
const bytes = (...n) => new Uint8Array(n);

test('recognizes allowed image signatures rather than extensions or declared MIME', () => {
  assert.equal(C.sniffImage(bytes(137,80,78,71,13,10,26,10)), 'image/png');
  assert.equal(C.sniffImage(bytes(255,216,255)), 'image/jpeg');
  assert.equal(C.sniffImage(bytes(71,73,70,56,57,97)), 'image/gif');
  assert.equal(C.sniffImage(bytes(71,73,70,56,55,97)), 'image/gif');
  assert.equal(C.sniffImage(bytes(82,73,70,70,0,0,0,0,87,69,66,80)), 'image/webp');
  assert.equal(C.sniffImage(bytes(82,73,70,70,0,0,0,0,87,65,86,69)), null);
  assert.equal(C.sniffImage(new TextEncoder().encode('<svg onload="alert(1)">')), null);
  assert.equal(C.sniffImage(bytes(137,80,78,71)), null);
  assert.equal(C.sniffImage(bytes()), null);
});
test('names are normalized and bounded without silently interpreting markup', () => {
  assert.equal(C.normalizeName('  card  \n hero  '), 'card hero');
  assert.equal(C.normalizeName('   '), 'Untitled');
  assert.equal(C.normalizeName('   ', ''), '');
  assert.equal(C.normalizeName('<img src=x onerror=x>'), '<img src=x onerror=x>');
  assert.equal(Array.from(C.normalizeName('😀'.repeat(110))).length, 100);
});
test('tags preserve case of first appearance, deduplicate and bound length/count', () => {
  assert.deepEqual(C.normalizeTags(' cover, Cover,  project  art , ,青蓝'), ['cover', 'project art', '青蓝']);
  assert.equal(C.normalizeTags(Array.from({length: 20}, (_,i) => 'tag'+i)).length, 12);
  assert.equal(Array.from(C.normalizeTags('😀'.repeat(40))[0]).length, 32);
});
const row = (id, name, tags, status, t, size = 500) => ({
  id, name, originalName: name + '.png', tags, status, createdAt: t, updatedAt: t,
  size, width: 100, height: 80, type: 'image/png', blob: new Blob([id])
});
const assets = [
  row('1','Logo 10',['Gold','all'],'draft',1),
  row('2','Logo 2',['blue'],'approved',3,900),
  row('3','Poster',['Blue','cover'],'archived',2)
];
test('search across display names, original names and tags, and combine filters', () => {
  assert.deepEqual(C.filterAssets(assets,{query:'logo blue'}).map(a => a.id), ['2']);
  assert.deepEqual(C.filterAssets(assets,{tag:'blue', status:'archived'}).map(a => a.id), ['3']);
  assert.deepEqual(C.filterAssets(assets,{tag:'all'}).map(a => a.id), ['1']);
  assert.deepEqual(C.filterAssets(assets,{query:'poster.png'}).map(a => a.id), ['3']);
  assert.deepEqual(C.filterAssets(assets,{query:'not-found'}), []);
});
test('sorting does not mutate the original library', () => {
  assert.deepEqual(C.filterAssets(assets,{sort:'name'}).map(a => a.id), ['2','1','3']);
  assert.deepEqual(C.filterAssets(assets,{sort:'oldest'}).map(a => a.id), ['1','3','2']);
  assert.deepEqual(C.filterAssets(assets,{sort:'newest'}).map(a => a.id), ['2','3','1']);
  assert.deepEqual(C.filterAssets(assets,{sort:'largest'}).map(a => a.id), ['2','1','3']);
  assert.deepEqual(assets.map(a => a.id), ['1','2','3']);
});
test('export selection takes precedence over filters and preserves selection order', () => {
  const filtered = C.filterAssets(assets,{status:'approved'});
  assert.deepEqual(C.exportScope(assets,filtered,new Set()).map(a=>a.id), ['2']);
  assert.deepEqual(C.exportScope(assets,filtered,new Set(['3','1','removed'])).map(a=>a.id), ['3','1']);
});
test('metadata export is portable JSON and excludes Blob and image URL fields', () => {
  const data = C.metadataDocument(assets,'2026-12-25T00:00:00.000Z');
  assert.equal(data.format, 'suogallery-metadata');
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.appVersion, C.VERSION);
  assert.equal(data.assets[0].name, 'Logo 10');
  assert.equal(data.assets[0].status, 'draft');
  assert.ok(!('blob' in data.assets[0]));
  assert.ok(!('url' in data.assets[0]));
  assert.equal(JSON.parse(JSON.stringify(data)).assets.length,3);
});
test('contact sheet layout bounded and aspect-fit geometry preserves ratio', () => {
  assert.equal(C.sheetLayout(1).columns, 1);
  assert.equal(C.sheetLayout(6).columns, 4);
  assert.equal(C.sheetLayout(6).rows, 2);
  assert.ok(C.sheetLayout(C.MAX_SHEET_IMAGES).width * C.sheetLayout(C.MAX_SHEET_IMAGES).height < 10000000);
  assert.throws(() => C.sheetLayout(0), RangeError);
  assert.throws(() => C.sheetLayout(C.MAX_SHEET_IMAGES + 1), RangeError);
  assert.deepEqual(C.containRect(200,100,100,100), {x:0,y:25,width:100,height:50});
  assert.deepEqual(C.containRect(100,200,100,100), {x:25,y:0,width:50,height:100});
  assert.throws(()=>C.containRect(0,1,2,3),RangeError);
});
test('bytes and status helper output is accurate on edge values', () => {
  assert.equal(C.formatBytes(0), '0 B');
  assert.equal(C.formatBytes(1024), '1.0 KB');
  assert.equal(C.formatBytes(1048576), '1.0 MB');
  assert.equal(C.formatBytes(NaN), '—');
  assert.equal(C.statusName('approved'), 'Approved');
  assert.equal(C.statusName('unrecognized'), 'Draft');
});
