const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
if (!globalThis.crypto) globalThis.crypto = require('node:crypto').webcrypto;
const B = require('../backup.js');
const Z = require('../vendor/fflate.js');
const fixture = name => fs.readFileSync(path.join(__dirname,'fixtures',name));
function asset(id, name='blue-layout.png', color='blue') {
  const bytes = fixture(name);
  return { id, name: color, originalName: name, tags: ['design','v1'], status:'approved',
    type:'image/png', size:bytes.length, width: name.startsWith('blue')?400:320,
    height:name.startsWith('blue')?250:320,createdAt:1000,updatedAt:2000,
    blob:new Blob([bytes],{type:'image/png'}) };
}
async function archive() {return B.makeBackup([asset('a'),asset('b','light-layout.png','light')]);}
function repack(contents) { return Z.zipSync(contents,{level:0}); }
function manifest(contents, fn) {
  const data=JSON.parse(new TextDecoder().decode(contents['manifest.json'])); fn(data);
  contents['manifest.json']=new TextEncoder().encode(JSON.stringify(data));
}
test('whole-library archive round trips original bytes, metadata, old records',async()=>{
  const before=[asset('a'),asset('b','light-layout.png','light')];
  const after=await B.parseBackup(await B.makeBackup(before));
  assert.equal(after.length,2);
  for(let i=0;i<2;i++){
    const {blob:oldBlob,...old}=before[i],{blob,sha256,...rest}=after[i];
    assert.deepEqual(rest,old); assert.deepEqual(Buffer.from(await blob.arrayBuffer()),Buffer.from(await oldBlob.arrayBuffer()));
    assert.match(sha256,/^[a-f0-9]{64}$/);
  }
});
test('exact duplicate preserves candidates; diff bytes with same size are not duplicates',async()=>{
  const existing=asset('a'), renamed={...asset('b'),name:'changed'};
  assert.equal(await B.isExactDuplicate(renamed,[existing]),true);
  const data=new Uint8Array(await renamed.blob.arrayBuffer()); data[data.length-1]^=1;
  const changed={...renamed,blob:new Blob([data])};
  assert.equal(await B.isExactDuplicate(changed,[existing]),false);
});
test('reject altered image content even if archive is rebuilt',async()=>{
  const files=Z.unzipSync(await archive()); files['images/0'][files['images/0'].length-1]^=1;
  await assert.rejects(B.parseBackup(repack(files)),/checksum mismatch/);
});
test('reject unexpected path, compressed ZIP and metadata mismatches',async()=>{
  const files=Z.unzipSync(await archive());
  files['../escape']=new Uint8Array([1]);
  await assert.rejects(B.parseBackup(repack(files)),/Unexpected archive entry/);
  delete files['../escape'];
  await assert.rejects(B.parseBackup(Z.zipSync(files,{level:6})),/Unsupported or oversized/);
  manifest(files,m=>{m.assets[1].id=m.assets[0].id;});
  await assert.rejects(B.parseBackup(repack(files)),/Duplicate backup asset ID/);
});
test('reject missing assets, invalid type, dimensions and corrupt ZIP',async()=>{
  let files=Z.unzipSync(await archive());delete files['images/0'];
  await assert.rejects(B.parseBackup(repack(files)),/inconsistent backup/);
  files=Z.unzipSync(await archive());manifest(files,m=>{m.assets[0].type='image/svg+xml';});
  await assert.rejects(B.parseBackup(repack(files)),/Invalid backup asset metadata/);
  files=Z.unzipSync(await archive());manifest(files,m=>{m.assets[0].width=1e9;});
  await assert.rejects(B.parseBackup(repack(files)),/Invalid backup asset metadata/);
  await assert.rejects(B.parseBackup(new Uint8Array(32)));
});
test('reject oversized counts and untrusted metadata; copy only supported fields',async()=>{
  const files=Z.unzipSync(await archive());manifest(files,m=>{m.assets[0].arbitrary='hello';});
  assert.equal((await B.parseBackup(repack(files)))[0].arbitrary,undefined);
  await assert.rejects(B.makeBackup(Array(501).fill(asset('a'))),/500 assets/);
  await assert.rejects(B.makeBackup([asset('a'),asset('a')]),/Duplicate backup asset ID/);
});
