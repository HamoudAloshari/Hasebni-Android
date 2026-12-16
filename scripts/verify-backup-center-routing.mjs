import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');

assert.ok(html.includes('onclick="hasebniOpenBackupCenterFromDrawer(\'ledger\')"'),
  'main Hasebni drawer must open the ledger centre directly');
assert.ok(html.includes('onclick="hasebniOpenBackupCenterFromDrawer(\'accounting\')"'),
  'accounting drawer must open the accounting centre directly');
assert.ok(!html.includes('id="backupCenterChooserModal"'),
  'the old two-choice intermediate centre must be removed');
assert.ok(html.includes('window.openBackupCenterChooser=function(){\n  window.openScopedBackupCenter(\'ledger\');\n};'),
  'legacy calls must resolve directly to the ledger centre');
assert.ok(html.includes('window.openScopedBackupCenter(kind);'),
  'the drawer handler must invoke the scoped centre opener');
assert.ok(html.includes('id="backupCenterLedgerModal"'));
assert.ok(html.includes('id="backupCenterAccountingModal"'));
assert.equal((html.match(/استعادة نسخة من تطبيق آخر/g) || []).length, 1,
  'external-app restore must remain only in the normal Hasebni ledger centre');
const ledgerModal = html.slice(html.indexOf('id="backupCenterLedgerModal"'), html.indexOf('id="backupCenterAccountingModal"'));
const accountingModal = html.slice(html.indexOf('id="backupCenterAccountingModal"'), html.indexOf('<!-- V7.6.11'));
assert.ok(ledgerModal.includes("openScopedExternalImportPicker('ledger')"),
  'normal Hasebni keeps external-app import');
assert.ok(!accountingModal.includes('other-import') &&
          !accountingModal.includes('openScopedExternalImportPicker'),
  'accounting centre must not offer external-app import');
assert.ok(accountingModal.includes("syncToGoogleDriveNow(false,'accounting')") &&
          accountingModal.includes("restoreScopedCloudBackup('accounting')") &&
          accountingModal.includes("saveScopedLocalBackup('accounting')") &&
          accountingModal.includes("restoreScopedLocalBackup('accounting')") &&
          accountingModal.includes("downloadScopedBackupToDownloads('accounting')"),
  'all independent accounting backup and restore actions must remain');
assert.ok(!html.includes('استيراد خارجي'),
  'the old vague external import label must be absent');
assert.ok(html.includes('اختر الملف'),
  'external import help must use the approved concise wording');
assert.ok(html.includes('<h3>📥 استيراد من تطبيق آخر</h3>'),
  'external import title must remain unchanged');
assert.ok(html.includes('اختر ملف JSON أو SQLite أو DB'),
  'external file type hint must use the exact approved wording');
assert.ok(html.includes("const input=$('externalImportFile');") && html.includes('input.click();'),
  'external import picker must use the existing visible file input and established importer');
assert.ok(!html.includes('hasebni-import-merge-replace-real-actions'),
  'experimental merge/replace wrapper must not intercept the stable import flow');
assert.ok(html.includes('الفتح بالبصمة') && html.includes('🫆'),
  'biometric button must use the agreed fingerprint icon and concise label');

console.log('PASS: main drawer routes directly to the ledger backup centre.');
console.log('PASS: accounting drawer routes directly to the accounting backup centre.');
console.log('PASS: old intermediate chooser is removed.');
console.log('PASS: both external-import actions and concise wording are updated.');
