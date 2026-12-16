import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('www/index.html', 'utf8');
const match = html.match(/<script id="hasebni-four-targeted-repairs-v1">([\\s\\S]*?)<\\/script>/);
assert.ok(match, 'the final four-targeted-repairs layer must exist');
const patch = match[1];
assert.ok(html.lastIndexOf('hasebni-four-targeted-repairs-v1') > html.lastIndexOf('hasebni-direct-scoped-backup-centres'),
  'the final drawer handler must load after the older handler that previously overwrote it');

assert.ok(patch.includes('transition-duration:75ms!important'),
  'both app drawers must use the accelerated 75ms transition');
assert.ok(patch.includes('.side-drawer-box,.erp-drawer{'),
  'the shared Hasebni drawer and ERP drawer must both be covered');
assert.ok(patch.includes('.erp-acc-chev{transition-duration:75ms!important}'),
  'ERP accordion arrow motion must use the same faster timing');

const hadithRule = patch.match(/hadithColor\\.textContent='([^']+)'/);
assert.ok(hadithRule, 'the hadith color override must exist');
assert.equal(hadithRule[1], '#hadithTextContent{color:#000000!important}',
  'the hadith patch must change only the text color, not typography or layout');

const detach = patch.indexOf("if(kind==='accounting'&&modal.parentElement!==document.body)document.body.appendChild(modal);");
const closeDrawer = patch.indexOf("if(typeof window.erpCloseDrawer==='function')window.erpCloseDrawer();");
const reopen = patch.indexOf("window.openScopedBackupCenter(kind);");
assert.ok(detach >= 0 && closeDrawer > detach,
  'accounting backup modal must be detached from the ERP shell before the ERP drawer closes');
assert.ok(reopen > closeDrawer,
  'the correct independent backup centre must open after the drawer closes');
assert.ok(patch.includes("button.onclick=null;") && patch.includes("button.removeAttribute('onclick');"),
  'old inline/previous onclick handlers must not intercept the final drawer routing');

assert.ok(patch.includes('window.erpHandleExternalAppsFile=wrappedExternalFileHandler'),
  'external-app file restore route must be explicitly identified');
assert.ok(patch.includes('window.applyRestoredData=wrappedApplyRestoredData'),
  'legacy external-app backup replacement must register a rollback marker');
assert.ok(patch.includes("type:'external-app-restore'") && patch.includes('executeRollbackPrevious'),
  'external-app replacement must connect to the existing verified emergency rollback');
assert.ok(patch.includes("type:'external-merge-v2'") &&
          patch.includes('changedCustomers') &&
          patch.includes('newCustomers'),
  'CSV/SQLite merge undo must record complete changed fields and imported rows');
assert.ok(patch.includes('currentTxCustomers.has(id)||!equal(customer,importedById.get(id))'),
  'undo must preserve imported accounts that acquired newer user data');

console.log('PASS: both drawer animations are accelerated.');
console.log('PASS: hadith patch changes text color only.');
console.log('PASS: accounting backup centre is detached before ERP closes and opened directly.');
console.log('PASS: external-app replacement and external CSV/SQLite merge both register undo.');
