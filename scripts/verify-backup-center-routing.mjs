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
assert.equal((html.match(/استعادة نسخة من تطبيق آخر/g) || []).length, 2,
  'both centres must use the agreed external restore wording');
assert.ok(!html.includes('استيراد خارجي'),
  'the old vague external import label must be absent');
assert.ok(html.includes('يدعم CSV وJSON وقواعد SQLite. اختر ملف النسخة وراجع معاينة البيانات قبل الاستيراد. لن تُحذف بياناتك الحالية.'),
  'external import help must be concise and retain the no-delete assurance');

console.log('PASS: main drawer routes directly to the ledger backup centre.');
console.log('PASS: accounting drawer routes directly to the accounting backup centre.');
console.log('PASS: old intermediate chooser is removed.');
console.log('PASS: both external-import actions and concise wording are updated.');
