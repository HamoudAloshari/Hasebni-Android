import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync('www/index.html','utf8');
const encoded=[...html.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)].map(m=>m[1]);
assert.ok(encoded.length>=24,'embedded production scripts must remain present');
const blocks=encoded.map(value=>Buffer.from(value,'base64').toString('utf8'));
const core=blocks[2],erp=blocks[3],pin=blocks[16],ledger=blocks[23];

// 1–2: the per-app undo controls are permanent, independent and below Download.
const ledgerCentre=html.slice(html.indexOf('id="backupCenterLedgerModal"'),html.indexOf('id="backupCenterAccountingModal"'));
const accountingStart=html.indexOf('id="backupCenterAccountingModal"');
const accountingEnd=html.indexOf('<!-- V7.6.11',accountingStart);
const accountingCentre=html.slice(accountingStart,accountingEnd);
assert.ok(ledgerCentre.indexOf("downloadScopedBackupToDownloads('ledger')")>=0);
assert.ok(ledgerCentre.indexOf('id="hsb_undo_ledger"')>ledgerCentre.indexOf("downloadScopedBackupToDownloads('ledger')"));
assert.ok(accountingCentre.indexOf("downloadScopedBackupToDownloads('accounting')")>=0);
assert.ok(accountingCentre.indexOf('id="hsb_undo_accounting"')>accountingCentre.indexOf("downloadScopedBackupToDownloads('accounting')"));
assert.ok(html.includes("window.hasebniUndoBackupAction('ledger')"));
assert.ok(html.includes("window.hasebniUndoBackupAction('accounting')"));
assert.ok(html.includes("if(selected.type==='scoped')return undoRestore('ledger')"));
assert.ok(html.includes("if(kind==='accounting')return undoRestore('accounting')"));
const bulkStart=html.indexOf('/* hasebniBulkSelectionV1 */');
const bulkEnd=html.indexOf('</script>',bulkStart);
const bulk=html.slice(bulkStart,bulkEnd);
assert.ok(!bulk.includes('document.body.appendChild(undo);'),'floating undo element must no longer be attached to the page');
assert.ok(bulk.includes('function showUndoNotice(){hideUndoNotice()}'));
assert.ok(!bulk.includes('setTimeout(hideUndoNotice,60000)'));
assert.ok(html.includes('window.__hasebniScopedRestoreInProgress=kind'));
assert.ok(html.includes('window.__hsbSkipRollback=true;window.__hasebniScopedRestoreInProgress=kind;try{await originalApply.call(window,data);await refreshVisibleDataAfterRestore(kind)}'));
assert.ok(core.includes('if(!window.__hasebniScopedRestoreInProgress)await setRollback(t)'),
  'scoped restores must not create a whole-app emergency rollback that could undo the other app');

// 3: PIN is hashed at rest, old raw PINs migrate, and backups never carry device PIN material.
assert.ok(pin.includes('appData.settings.securityPinSalt = salt'));
assert.ok(pin.includes('appData.settings.securityPinHash = hash'));
assert.ok(pin.includes('delete appData.settings.securityPin'));
assert.ok(pin.includes('window.__hasebniMigratePinIfNeeded = async function'));
assert.ok(pin.includes('window.hasebniGetSessionPin = function'));
assert.ok(pin.includes('hasebniRecoveryChallenge'));
assert.ok(pin.includes('HASEBNI_PIN_RECOVERY_OTP_V2'));
assert.ok(!/appData\.settings\.securityPin\s*=\s*clean/.test(pin),
  'new or reset PIN must never be assigned to persistent appData.settings');
assert.ok(core.includes('["securityPin","securityPinHash","securityPinSalt","hasPin"].forEach(k=>delete e.settings[k])'));
assert.ok(core.includes('hasebniGetSessionPin()'));
assert.ok(core.includes('hasebniKeepDevicePinOnRestore(merged.settings)'),
  'restoring older backups must preserve the current device PIN hash rather than overwrite it');
assert.ok(core.includes('delete merged.settings.securityPin'));

// 4: a product created after ledger cutover with opening stock must create its opening GL journal and FIFO layer.
assert.ok(ledger.includes("wrapGlobal('erpAddProduct'"));
assert.ok(ledger.includes("pushEntry('product-opening-stock'"));
assert.ok(ledger.includes("amountLine('1130','المخزون السلعي: '+p.name,value,'D',cur"));
assert.ok(ledger.includes("amountLine('3100','رأس المال والأرصدة الافتتاحية',value,'C',cur"));
assert.ok(ledger.includes("ensureLotCoverage(p,'WH-MAIN',cur,qty,unitCost)"));

// 5: preserve connected posting paths for invoices, sales, purchases, expenses and inventory.
for(const term of [
  'const originalErpSaveInvoice=window.erpSaveInvoice',
  "wrapGlobal('registerBusinessPurchase'",
  "wrapGlobal('registerBusinessCashSale'",
  "wrapGlobal('registerBusinessExpense'",
  'function postInventoryAdjustment',
  'function applyInvoiceLots',
  'function reverseInvoiceInventory',
  'function issueLots',
  'function pushEntry',
  'function reverseEntry'
]) assert.ok(ledger.includes(term),'missing financial linkage: '+term);

// 6: OAuth ignores unrelated callbacks and waits for the deep-link/launch URL response.
assert.ok(core.includes('const candidates=[];const hash=p.indexOf("#"),query=p.indexOf("?")'));
assert.ok(core.includes('if(!h)return;const token=h.get("access_token")||h.get("accessToken")'));
assert.ok(core.includes('o.getLaunchUrl()'));
assert.ok(core.includes('missingCallbackTimer'));
assert.ok(core.includes('عاد التطبيق من Google دون رمز وصول'));
assert.ok(!core.includes('h.get("error")||"\\u062A\\u0645 \\u0627\\u0644\\u0625\\u0644\\u063A\\u0627\\u0621"'),
  'partial/unrelated callback must not be treated as explicit user cancellation');

// 7: main ledger and accounting storage stay independent; the financial link stays in ledger wrappers.
const isolation=fs.readFileSync('www/accounting-isolation.js','utf8');
assert.ok(isolation.includes('Hasebni_Accounting_Vault'));
assert.ok(isolation.includes('__hasebniAccountingEncrypted'));
assert.ok(isolation.includes('await state.saveQueue'));
assert.ok(core.includes('HASEBNI_ACCOUNTING_BACKUP_KEYS'));
assert.ok(ledger.includes('function postPartyTransaction'));
assert.ok(ledger.includes('function partyBalanceLine'));

// 8: preserve file identity handoff and modal closure.
assert.ok(html.includes('visibleInput.files=transfer.files;'));
assert.ok(html.includes('window.handleExternalImportFile({target:visibleInput,currentTarget:visibleInput});'));
assert.ok(html.includes('closeCentre(kind,modal,modal.id)'));

// 9: share from native Android through Capacitor Share; keep Web Share and clipboard fallbacks.
assert.ok(core.includes('window.__hasebniNativePlugins&&window.__hasebniNativePlugins.Share'));
assert.ok(core.includes('nativeShare.share(payload)'));
assert.ok(core.includes('navigator.share'));

console.log('PASS: permanent undo actions are per-app; the transient banner is removed.');
console.log('PASS: scoped rollback cannot revert the other app.');
console.log('PASS: PIN hash-only storage, legacy migration, and backup PIN isolation.');
console.log('PASS: new product opening inventory is posted to the GL and FIFO.');
console.log('PASS: invoice, purchase, sale, expense, stock, party and reversal paths remain linked.');
console.log('PASS: Google return handling, storage isolation, import handoff and native Share.');
