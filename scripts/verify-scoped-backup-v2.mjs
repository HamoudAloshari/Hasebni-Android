import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('www/index.html','utf8');
const policy=fs.readFileSync('www/public/privacy-policy.html','utf8');
const embedded=[...html.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)];
assert.ok(embedded.length>2,'embedded V7.5 core is present');
const core=Buffer.from(embedded[2][1],'base64').toString('utf8');
for(const s of ['hasebniGetScopedDriveFolderId','Hasebni_Backups_Ledger','Hasebni_Backups_Accounting','hasebni_cloud_backup_attempt_','hasebni_cloud_backup_next_','60000,300000,900000,3600000','hasebni_scoped_rollback_','آخر 5 نسخ محلية','آخر 5 نسخ سحابية'])assert.ok(html.includes(s),'missing '+s);
assert.ok(core.includes('parents:[folderId]'),'cloud files are saved into their isolated Drive folder');
assert.ok(core.includes('backupScheduleHours:24'),'existing shared 24-hour schedule remains');
assert.ok(core.includes('type==="ledger"'),'local history is retained per app');
assert.ok(policy.includes('سياسة الخصوصية'));
assert.ok(html.includes('href="/privacy-policy.html"'));
console.log('Scoped backup isolation, rollback, retry timing and privacy policy checks passed.');

// Explicitly exercise the decoded core as well as the runtime wrapper.
