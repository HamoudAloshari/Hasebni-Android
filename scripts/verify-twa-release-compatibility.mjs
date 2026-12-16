import assert from 'node:assert/strict';
import fs from 'node:fs';

const asset=JSON.parse(fs.readFileSync('www/public/.well-known/assetlinks.json','utf8'));
const manifest=JSON.parse(fs.readFileSync('www/manifest.json','utf8'));
const config=JSON.parse(fs.readFileSync('capacitor.config.json','utf8'));
const sw=fs.readFileSync('www/sw.js','utf8');

assert.equal(asset[0].target.package_name,'app.netlify.hasebni.twa');
assert.deepEqual(asset[0].target.sha256_cert_fingerprints,[
 '58:DF:57:07:39:7A:74:71:0F:21:63:C2:94:23:24:C3:60:02:3F:97:28:7C:D7:5A:0A:A1:B0:AB:66:D9:3D:7A'
]);
assert.equal(manifest.start_url,'/index.html');
assert.equal(manifest.scope,'/');
assert.equal(config.appId,'app.netlify.hasebni.twa');
assert.match(sw,/CACHE_NAME\s*=\s*'hasebni-v8-twa-launch-2026-12-17'/);
assert.ok(sw.includes('self.skipWaiting()')&&sw.includes('self.clients.claim()'));

console.log('PASS: original TWA package identity and the supplied public certificate fingerprint remain unchanged.');
console.log('PASS: service-worker cache version is bumped for web update delivery.');
