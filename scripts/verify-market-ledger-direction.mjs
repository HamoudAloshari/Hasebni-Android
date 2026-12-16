import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)]
  .map(match => Buffer.from(match[1], 'base64').toString('utf8'));
const source = blocks.find(block => block.includes('function hasebniMapMarketLedgerDirection'));
assert.ok(source, 'production SQLite importer must expose its direction mapper');

const start = source.indexOf('function hasebniMapMarketLedgerDirection');
const marker = '\n window.__hasebniMapMarketLedgerDirection=hasebniMapMarketLedgerDirection;';
const end = source.indexOf(marker, start);
assert.ok(start >= 0 && end > start, 'could not extract the production direction mapper');
const functionSource = source.slice(start, end);

const context = {};
vm.runInNewContext(functionSource + '\nglobalThis.map=hasebniMapMarketLedgerDirection;', context);
const map = context.map;

// Exact rows read from the user's uploaded SQLite file (transactions.in/out).
const actualRows = [
  { customerId: 1, name: 'حمود', direction: '1', out: '500', in: '1', expectedAmount: 500, expectedType: 'debit' },
  { customerId: 2, name: 'صقر', direction: '1', out: '200', in: '1', expectedAmount: 200, expectedType: 'debit' },
  { customerId: 3, name: 'باريس', direction: '1', out: '600', in: '1', expectedAmount: 600, expectedType: 'debit' },
  { customerId: 4, name: 'محمد', direction: '-1', out: '2500', in: '-1', expectedAmount: 2500, expectedType: 'credit' }
];
for (const row of actualRows) {
  assert.deepEqual(
    JSON.parse(JSON.stringify(map(row.direction, Number(row.out), Number(row.in), true))),
    { amount: row.expectedAmount, type: row.expectedType },
    'wrong direction for imported account ' + row.name
  );
}

// Keep the pre-existing mappings for all documented direction codes.
assert.deepEqual(JSON.parse(JSON.stringify(map('0', 400, 0))), { amount: 400, type: 'credit' });
assert.deepEqual(JSON.parse(JSON.stringify(map('2', 300, 0))), { amount: 300, type: 'credit' });
assert.deepEqual(JSON.parse(JSON.stringify(map('debit', 125, 0))), { amount: 125, type: 'debit' });
assert.deepEqual(JSON.parse(JSON.stringify(map('credit', 0, 125))), { amount: 125, type: 'credit' });
assert.deepEqual(JSON.parse(JSON.stringify(map('', -90, 0, true))), { amount: 90, type: 'credit' });
// A different SQLite app without the confirmed Market balance-summary schema keeps the old fallback.
assert.deepEqual(JSON.parse(JSON.stringify(map('-1', 2500, -1, false))), { amount: 2500, type: 'debit' });

console.log('PASS: actual imported ledger rows retain their original debit/credit direction.');
console.log('PASS: Muhammad (in=-1, out=2500) maps to credit 2500.');
console.log('PASS: other three account directions and documented 0/2/text mappings are unchanged.');
console.log('PASS: the -1 credit rule is scoped to the confirmed Market balance-summary schema.');
