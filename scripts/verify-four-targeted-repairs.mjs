import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync('www/index.html','utf8');
const match=html.match(/<script id="hasebni-four-targeted-repairs-v1">([\s\S]*?)<\/script>/);
assert.ok(match,'final targeted repair layer must be present');
const patch=match[1];

assert.equal((html.match(/window\.hasebniOpenBackupCenterFromDrawer\s*=/g)||[]).length,1,
  'exactly one global drawer opener must remain');
assert.ok(html.includes(`onclick="return window.hasebniOpenBackupCenterFromDrawer('accounting')`),
  'accounting drawer must use a direct click handler');
assert.ok(!patch.includes("target.closest('#erpBackupCenterAccountingItem')"),
  'accounting button must not have a competing delegated click path');
const detach=patch.indexOf("if(kind==='accounting'&&modal.parentElement!==document.body)document.body.appendChild(modal);");
const close=patch.indexOf("if(typeof window.erpCloseDrawer==='function')window.erpCloseDrawer();");
const open=patch.indexOf("modal.style.setProperty('display','flex','important');");
const nav=patch.indexOf('window.pushNav(id,()=>closeCentreVisual(kind,modal))');
assert.ok(detach>=0&&close>detach&&open>close&&nav>close,
  'accounting modal is detached before ERP closes, then opened with back navigation');
assert.ok(patch.includes('transition-duration:50ms!important')&&
          patch.includes('.side-drawer-box,.erp-drawer{')&&
          patch.includes('.erp-acc-chev'),
  'drawer and accordion movement must use the faster timing');

const settings=(html.match(/<style id="hasebni-settings-tight-layout-final">([\s\S]*?)<\/style>/)||[])[1];
assert.ok(settings&&settings.includes('height:24px!important')&&
          settings.includes('height:27px!important')&&
          settings.includes('width:28px!important'),
  'settings vertical dimensions must be reduced');

const hadith=patch.match(/hadithColor\.textContent='([^']+)'/);
assert.ok(hadith);
assert.equal(hadith[1],'#hadithTextContent{color:#000000!important}',
  'the existing hadith text color-only adjustment must be preserved');
assert.ok(patch.includes('window.erpHandleExternalAppsFile=wrappedExternalFileHandler')&&
          patch.includes('window.erpCloseDrawer')&&
          patch.includes('window.applyRestoredData=wrappedApplyRestoredData')&&
          patch.includes("type:'external-app-restore'")&&
          patch.includes("type:'external-merge-v2'"),
  'the agreed external-app restore and merge undo functionality must be preserved');

const finalPickerStart=html.lastIndexOf('function closeBackupCenterAfterExternalSelection(kind){');
assert.ok(finalPickerStart>=0,'final shared external-app picker must be present');
const pickerLayer=html.slice(finalPickerStart,finalPickerStart+9000);
assert.ok(pickerLayer.includes('const input=getExternalInput();')&&
          pickerLayer.includes('input.dataset.expectedKind=kind;')&&
          pickerLayer.includes('input.click();'),
  'both backup centres must use the dedicated scoped document picker');
assert.ok(pickerLayer.includes('window.openScopedExternalImportPicker=function(kind){')&&
          pickerLayer.includes('closeBackupCenterAfterExternalSelection(expected);')&&
          pickerLayer.includes('window.importBackupFile(event);')&&
          pickerLayer.includes('const transfer=new DataTransfer();')&&
          pickerLayer.includes('visibleInput.files=transfer.files;')&&
          pickerLayer.includes('window.handleExternalImportFile({target:visibleInput,currentTarget:visibleInput});'),
  'the selected file must close its source centre before entering the existing JSON/SQLite importer');
assert.ok(!pickerLayer.includes("const input=$('externalImportFile');")&&
          !pickerLayer.includes('window.openExternalImportModal();\n    }else{'),
  'the generic import modal must not be opened over the document picker');


assert.ok(html.includes("if(el.closest('.account-row')||el.children.length)return;") &&
          html.includes("if(/^[\\/\\\\]$/.test(String(el.textContent||'').trim()))el.remove();"),
  'orphan slash wrappers may be removed only outside actual account rows');
const nativePrep=fs.readFileSync('scripts/prepare-native.py','utf8');
assert.ok(nativePrep.includes("old_import_start = 'function executeExternalImport(){'") &&
          nativePrep.includes('await flushStore()') &&
          nativePrep.includes('renderAccountList()') &&
          nativePrep.includes('updateTotalsDisplay()'),
  'external import must wait for durable storage before refreshing visible account names and totals');
assert.ok(nativePrep.includes("r'\\g<1>15000\\g<2>'") &&
          nativePrep.includes('googleAuthPromise.then(()=>{googleAuthPromise=null},()=>{googleAuthPromise=null})') &&
          !nativePrep.includes('googleAuthCooldownUntil'),
  'Google OAuth must not reject a delayed first deep-link return or block the immediate retry');
assert.ok(html.includes('<span>إشعار الأحاديث</span>')&&!html.includes('<span>أحاديث البركة</span>'),
  'the hadith setting must use the agreed concise label');
assert.ok(html.includes("/6\\s*أرقام\\s*\\(اختياري\\)|تأكيد الرمز/.test(placeholder)") &&
          html.includes("el.removeAttribute('placeholder')"),
  'the confirmation phrase must be removed from the PIN input placeholder');
assert.ok(patch.includes("document.getElementById('erpSuiteModal')")&&
          patch.includes("window.closeModal('erpSuiteModal')")&&
          patch.includes("getComputedStyle(suite).display!=='none'"),
  'after importing the selected file from the ERP drawer, close the full ERP shell as well as its drawer');

console.log('PASS: settings dimensions reduced.');
console.log('PASS: accounting sidebar has a single consolidated opener.');
console.log('PASS: both drawer transitions are faster.');
console.log('PASS: hadith and external-import rollback functions preserved.');
