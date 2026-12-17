import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');

assert.ok(html.includes('onclick="hasebniOpenBackupCenterFromDrawer(\'ledger\')"'),
  'main Hasebni drawer must continue to open the ledger centre');
assert.ok(html.includes(`<button id="erpBackupCenterAccountingItem" type="button" class="erp-drawer-row" onclick="return window.hasebniOpenBackupCenterFromDrawer('accounting')">`),
  'accounting drawer must call its one stable opener directly');
assert.ok(!html.includes('id="backupCenterChooserModal"'),
  'the old two-choice intermediate centre must remain removed');
assert.ok(html.includes('window.openBackupCenterChooser=function(){\n  window.openScopedBackupCenter(\'ledger\');\n};'),
  'legacy calls must resolve directly to the ledger centre');
assert.ok(html.includes('window.openScopedBackupCenter=function(kind){'),
  'the shared Google-session / scoped-data centre opener must remain');
assert.ok(html.includes('id="backupCenterLedgerModal"'));
assert.ok(html.includes('id="backupCenterAccountingModal"'));
assert.equal((html.match(/استعادة نسخة من تطبيق آخر/g) || []).length, 1,
  'external-app restore must remain only in the normal Hasebni centre');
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
  'the old vague external import label must remain absent');
assert.ok(html.includes('<h3>📥 استيراد من تطبيق آخر</h3>'),
  'external import title must remain unchanged');
assert.ok(html.includes('اختر ملف JSON أو SQLite أو DB'),
  'external file type hint must use the approved concise wording');
assert.ok(html.includes("let input=$('hasebniScopedExternalBackupInput');") &&
          html.includes('function closeBackupCenterAfterExternalSelection(kind)') &&
          html.includes('const input=getExternalInput();') &&
          html.includes('input.dataset.expectedKind=kind;') &&
          html.includes('input.click();') &&
          html.includes('window.importBackupFile(event);') &&
          html.includes('const transfer=new DataTransfer();') &&
          html.includes('visibleInput.files=transfer.files;') &&
          html.includes('window.handleExternalImportFile({target:visibleInput,currentTarget:visibleInput});'),
  'external import must use the dedicated picker, close the source centre, and keep the validated JSON/SQLite importers');
assert.ok(html.includes("target.closest('.hasebni-backup-action')") &&
          html.includes("button.closest('#backupCenterLedgerModal,#backupCenterAccountingModal')") &&
          html.includes('closeCentre(kind,modal,modal.id);'),
  'a selected local/cloud backup action must close its centre before opening the next screen');
assert.ok(html.includes('hasebni-account-list-orphan-slash-cleanup') &&
          html.includes('#accountsListContainer::before,') &&
          html.includes('#accountsListContainer .account-row::before,') &&
          html.includes("if(/^\\s*[\\/\\\\]\\s*$/.test(value))node.nodeValue='';"),
  'the existing orphan-slash cleanup must remain intact while the n/n/ glyph fix is preserved');
assert.ok(!html.includes('hasebni-import-merge-replace-real-actions'),
  'experimental merge/replace wrapper must not intercept the stable import flow');
assert.ok(html.includes('الفتح بالبصمة') && html.includes('🫆'),
  'biometric button must retain the agreed icon and label');

console.log('PASS: ledger and accounting backup centres use separate data scopes.');
console.log('PASS: accounting drawer now has one stable delegated click target.');
console.log('PASS: old intermediate chooser and experimental import interception remain absent.');
