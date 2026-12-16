import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync('www/index.html','utf8');
const match=html.match(/<script id="hasebni-four-targeted-repairs-v1">([\s\S]*?)<\/script>/);
assert.ok(match,'final targeted repair layer must be present');
const patch=match[1];

assert.equal((html.match(/window\.hasebniOpenBackupCenterFromDrawer\s*=/g)||[]).length,1,
  'exactly one global drawer opener must remain');
assert.ok(patch.includes("target.closest('#erpBackupCenterAccountingItem')"),
  'accounting drawer is handled through the stable button ID');
assert.ok(patch.includes("document.addEventListener('click',event=>")&&patch.includes('},true);'),
  'delegated click listener must capture the click before inline/legacy handlers');
const detach=patch.indexOf("if(kind==='accounting'&&modal.parentElement!==document.body)document.body.appendChild(modal);");
const close=patch.indexOf("if(typeof window.erpCloseDrawer==='function')window.erpCloseDrawer();");
const open=patch.indexOf("modal.style.setProperty('display','flex','important');");
const nav=patch.indexOf('window.pushNav(id,()=>closeCentreVisual(kind,modal))');
assert.ok(detach>=0&&close>detach&&open>close&&nav>close,
  'accounting modal is detached before ERP closes, then opened with back navigation');
assert.ok(patch.includes('transition-duration:70ms!important')&&
          patch.includes('.side-drawer-box,.erp-drawer{')&&
          patch.includes('.erp-acc-chev'),
  'drawer and accordion movement must use the faster timing');

const settings=(html.match(/<style id="hasebni-settings-tight-layout-final">([\s\S]*?)<\/style>/)||[])[1];
assert.ok(settings&&settings.includes('height:27px!important')&&
          settings.includes('height:30px!important')&&
          settings.includes('width:34px!important'),
  'settings vertical dimensions must be reduced');

const hadith=patch.match(/hadithColor\.textContent='([^']+)'/);
assert.ok(hadith);
assert.equal(hadith[1],'#hadithTextContent{color:#000000!important}',
  'the existing hadith text color-only adjustment must be preserved');
assert.ok(patch.includes('window.erpHandleExternalAppsFile=wrappedExternalFileHandler')&&
          patch.includes('window.applyRestoredData=wrappedApplyRestoredData')&&
          patch.includes("type:'external-app-restore'")&&
          patch.includes("type:'external-merge-v2'"),
  'the agreed external-app restore and merge undo functionality must be preserved');

console.log('PASS: settings dimensions reduced.');
console.log('PASS: accounting sidebar has a single consolidated opener.');
console.log('PASS: both drawer transitions are faster.');
console.log('PASS: hadith and external-import rollback functions preserved.');
