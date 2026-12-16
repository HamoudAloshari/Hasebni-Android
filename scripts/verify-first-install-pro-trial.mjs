import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
function scriptById(id) {
  const startTag = '<script id="' + id + '">';
  const start = html.indexOf(startTag);
  assert.ok(start >= 0, 'missing script: ' + id);
  const contentStart = start + startTag.length;
  const end = html.indexOf('</script>', contentStart);
  assert.ok(end >= 0, 'unterminated script: ' + id);
  return html.slice(contentStart, end);
}
const detectionSource = scriptById('hasebni-first-install-trial-detection');
const trialSource = scriptById('hasebni-automatic-six-month-pro-trial');

function makeStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    values,
    getItem(key) { return values.has(key) ? String(values.get(key)) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}
async function runDetection(seed) {
  const window = {};
  const localStorage = makeStorage(seed);
  const context = { window, localStorage, console };
  vm.runInNewContext(detectionSource, context, { filename: 'first-install-detection.js' });
  return window.__hasebniFirstInstallCandidate;
}
function makeTrialContext({ candidate, settings = {}, now }) {
  let saved = 0;
  const localStorage = makeStorage();
  const elements = new Map();
  for (const id of ['drawerProText', 'drawerProStatus', 'drawerProItem']) {
    elements.set(id, { textContent: '', style: {} });
  }
  const document = { getElementById: id => elements.get(id) || null };
  const appData = { settings: { ...settings }, customers: [], transactions: [] };
  const window = {
    __hasebniFirstInstallCandidate: candidate,
    getTrustedClockNow: () => now.value,
    isProActive: () => false,
    updateProVisibility: () => {
      const title = document.getElementById('drawerProText');
      if (title) title.textContent = window.isProActive() ? 'legacy pro title' : 'legacy free title';
      return true;
    },
    checkProLicenseExpiry: () => true,
    afterUnlock: () => true,
    saveStoreData: () => { saved++; return true; },
    flushStore: async () => true,
    buildExportData: () => ({ settings: { ...appData.settings } })
  };
  const context = { window, localStorage, document, appData, console, Date, Math, Number, String, JSON };
  vm.runInNewContext(trialSource, context, { filename: 'automatic-pro-trial.js' });
  return { window, localStorage, document, appData, now, saved: () => saved };
}

// Fresh install: six calendar months, green active state, one durable local trial record.
assert.equal(await runDetection({}), true, 'fresh install should be detected');
const now = { value: new Date('2026-01-31T12:00:00.000Z').getTime() };
const fresh = makeTrialContext({ candidate: true, now });
await fresh.window.afterUnlock();
const firstRecord = JSON.parse(fresh.localStorage.getItem('hasebni_pro_auto_trial_v1'));
const expectedExpiry = new Date('2026-07-31T12:00:00.000Z').getTime();
assert.equal(firstRecord.startedAt, now.value);
assert.equal(firstRecord.expiresAt, expectedExpiry, 'trial must end six calendar months later');
assert.equal(fresh.appData.settings.isPro, true);
assert.equal(fresh.appData.settings.proExpiryTimestamp, expectedExpiry);
assert.equal(fresh.window.isProActive(), true);
assert.equal(fresh.document.getElementById('drawerProText').textContent, 'حاسبني PRO');
assert.match(fresh.document.getElementById('drawerProStatus').textContent, /^مفعّل/);
assert.equal(fresh.document.getElementById('drawerProItem').style.background, '#ECFDF5');
assert.ok(fresh.saved() >= 1, 'trial must persist to the app database');

// Returning to the app must retain the same expiry, never restart the six months.
const originalExpiry = firstRecord.expiresAt;
now.value += 7 * 24 * 60 * 60 * 1000;
await fresh.window.afterUnlock();
const secondRecord = JSON.parse(fresh.localStorage.getItem('hasebni_pro_auto_trial_v1'));
assert.equal(secondRecord.expiresAt, originalExpiry);
assert.equal(fresh.appData.settings.autoProTrialExpiresAt, originalExpiry);

// Trial metadata must not transfer to another device in backups.
const exported = fresh.window.buildExportData('ledger');
assert.equal(exported.settings.autoProTrialVersion, undefined);
assert.equal(exported.settings.autoProTrialStartedAt, undefined);
assert.equal(exported.settings.autoProTrialExpiresAt, undefined);
assert.equal(exported.settings.isPro, false);
assert.equal(exported.settings.proExpiryTimestamp, 0);
assert.equal(fresh.appData.settings.isPro, true, 'export sanitizing must not mutate live settings');

// Expired trial stops granting PRO.
now.value = originalExpiry + 1000;
assert.equal(fresh.window.isProActive(), false);
await fresh.window.afterUnlock();
assert.equal(fresh.appData.settings.isPro, false);

// Existing installation does not receive a new trial.
assert.equal(await runDetection({ hasebni_app_code_unique: 'HAS-1234-YE' }), false);
const existing = makeTrialContext({
  candidate: false,
  settings: { accountCode: 'HAS-1234-YE', isPro: false },
  now: { value: new Date('2026-12-16T00:00:00.000Z').getTime() }
});
await existing.window.afterUnlock();
assert.equal(existing.localStorage.getItem('hasebni_pro_auto_trial_v1'), null);
assert.equal(existing.window.isProActive(), false);

// A manually issued signed license takes precedence and is not replaced.
const manual = makeTrialContext({
  candidate: true,
  settings: { proToken: 'HPRO2-MANUAL-SIGNED-TOKEN', isPro: true,
    proExpiryTimestamp: new Date('2027-01-01T00:00:00.000Z').getTime() },
  now: { value: new Date('2026-12-16T00:00:00.000Z').getTime() }
});
manual.window.isProActive = () => true;
await manual.window.afterUnlock();
assert.equal(manual.localStorage.getItem('hasebni_pro_auto_trial_v1'), null);
assert.equal(manual.appData.settings.proToken, 'HPRO2-MANUAL-SIGNED-TOKEN');
assert.equal(manual.appData.settings.proExpiryTimestamp, new Date('2027-01-01T00:00:00.000Z').getTime());

// The existing HPRO2 verifier and manual activation function remain in the core engine.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decodeBase64Utf8(value) {
  const bytes = [];
  let accumulator = 0, bits = 0;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) continue;
    accumulator = (accumulator << 6) | digit;
    bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((accumulator >> bits) & 255); }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}
const embedded = [...html.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)]
  .map(match => decodeBase64Utf8(match[1]));
const licenseEngine = embedded.find(source => source.includes('function verifySignedProToken'));
assert.ok(licenseEngine, 'existing HPRO2 signature verifier must remain');
assert.ok(licenseEngine.includes('async function verifyAndActivatePro()'),
  'existing manual activation must remain');
assert.ok(licenseEngine.includes('HPRO2|'), 'signed HPRO2 message format must remain unchanged');

console.log('PASS: first install receives one six-calendar-month PRO trial.');
console.log('PASS: existing installs do not receive a new trial.');
console.log('PASS: returning users retain the original expiry; trial does not restart.');
console.log('PASS: expired trial stops granting PRO.');
console.log('PASS: trial does not transfer in ledger backups.');
console.log('PASS: existing HPRO2 signature verification and manual activation remain present.');
