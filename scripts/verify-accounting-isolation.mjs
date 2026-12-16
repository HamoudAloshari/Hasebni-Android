import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const source = fs.readFileSync(new URL('../www/accounting-isolation.js', import.meta.url), 'utf8');
assert.match(source, /Hasebni_Accounting_Vault/);
assert.match(source, /__hasebniAccountingEncrypted/);
assert.match(source, /enumerable:\s*false/);
assert.match(source, /__hasebniNormalizeBrokenGlyph/);
assert.match(source, /await state\.saveQueue/);
assert.doesNotMatch(source, /indexedDB\.deleteDatabase/);

function makeIndexedDB() {
  const databases = new Map();
  function makeDb(name) {
    let stores = databases.get(name);
    if (!stores) {
      stores = new Map();
      databases.set(name, stores);
    }
    const db = {
      objectStoreNames: { contains: key => stores.has(key) },
      createObjectStore(key) { if (!stores.has(key)) stores.set(key, new Map()); },
      transaction(storeName) {
        const store = stores.get(storeName);
        assert.ok(store, 'missing object store ' + storeName);
        const tx = { error: null };
        tx.objectStore = () => ({
          get(key) {
            const req = {};
            setTimeout(() => {
              req.result = store.get(key);
              if (req.onsuccess) req.onsuccess();
            }, 0);
            return req;
          },
          put(value, key) {
            store.set(key, value);
            setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 0);
          }
        });
        return tx;
      },
      close() {}
    };
    return db;
  }
  return {
    databases,
    open(name) {
      const request = {};
      const existed = databases.has(name);
      const db = makeDb(name);
      request.result = db;
      setTimeout(() => {
        if (!existed && request.onupgradeneeded) {
          request.onupgradeneeded({ target: { result: db } });
        }
        setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
      }, 0);
      return request;
    }
  };
}

function createContext(indexedDB, initialAppData) {
  const textNode = {
    nodeType: 3,
    nodeValue: 'broken glyph n/n/ and ' + brokenBackslashToken + ' must disappear',
    parentElement: { tagName: 'SPAN' }
  };
  const body = { _nodes: [textNode] };
  let observerInstance = null;
  class FakeMutationObserver {
    constructor(callback) { this.callback = callback; observerInstance = this; }
    observe() {}
    disconnect() {}
  }
  const document = {
    readyState: 'complete',
    body,
    addEventListener() {},
    createTreeWalker(root) {
      const nodes = [];
      const visit = value => {
        if (!value) return;
        if (value.nodeType === 3) nodes.push(value);
        for (const child of value._nodes || []) visit(child);
      };
      visit(root);
      let index = 0;
      return { nextNode: () => nodes[index++] || null };
    }
  };
  const window = {
    indexedDB,
    crypto: webcrypto,
    showAppToast() {},
    idbGetSafe: async () => ({ ok: true, value: null }),
    saveStoreData() { return true; },
    flushStore: async () => true,
    buildExportData(kind) {
      return Object.assign(JSON.parse(JSON.stringify(initialAppData)), {
        backupFormat: 'hasebni-scoped-backup',
        backupVersion: 2,
        backupType: kind
      });
    },
    applyScopedBackup: async () => true,
    normalizeLegacyLedgerBackup: value => value
  };
  const context = {
    window,
    appData: initialAppData,
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    MutationObserver: FakeMutationObserver,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Array,
    Object,
    Promise,
    JSON,
    Date,
    String,
    Number,
    Error,
    console,
    setTimeout,
    clearTimeout,
    btoa,
    atob
  };
  vm.runInNewContext(source, context, { filename: 'accounting-isolation.js' });
  return { window, document, observer: () => observerInstance, textNode };
}

const brokenBackslashToken = 'n' + '\\' + 'n' + '\\';
const indexedDB = makeIndexedDB();
const appData = {
  customers: [{ id: 'ledger-customer' }],
  transactions: [{ id: 'ledger-tx', amount: 12 }],
  settings: { shopName: 'Test Store', activeErpWarehouseId: 'WH-OLD' },
  products: [],
  purchases: [],
  cashMovements: []
};
const first = createContext(indexedDB, appData);
await first.window.__hasebniAccountingReadyPromise;

// Simulate the first boot migration from the old shared appData payload.
appData.products = [{ id: 'legacy-product', stock: 7 }];
appData.cashMovements = [{ id: 'erp-cash', amount: 35 }];
appData.settings.activeErpWarehouseId = 'WH-LEGACY';
first.window.__hasebniDataReadyPromise = Promise.resolve(true);
await first.window.__hasebniDataReadyPromise;
await first.window.flushStore();

assert.equal(first.window.__hasebniAccountingStorageStatus().database, 'Hasebni_Accounting_Vault');
assert.equal(first.window.__hasebniAccountingStorageStatus().migrated, true);
assert.equal(appData.products[0].id, 'legacy-product');
assert.equal(appData.settings.activeErpWarehouseId, 'WH-LEGACY');
assert.equal(JSON.stringify(appData).includes('legacy-product'), false,
  'accounting records must not be serialized into the Hasebni master payload');
assert.equal(JSON.stringify(appData).includes('erp-cash'), false,
  'accounting cash movements must not be serialized into the Hasebni master payload');

const accountStore = indexedDB.databases.get('Hasebni_Accounting_Vault');
assert.ok(accountStore, 'a physically separate IndexedDB database must exist');
const encryptedRecord = accountStore.get('accounting_store').get('accounting_payload_v1');
assert.equal(encryptedRecord.__hasebniAccountingEncrypted, true);
assert.equal(JSON.stringify(encryptedRecord).includes('legacy-product'), false,
  'accounting payload must be encrypted, not stored as plaintext JSON');

const accountingBackup = first.window.buildExportData('accounting');
const ledgerBackup = first.window.buildExportData('ledger');
assert.equal(accountingBackup.products[0].id, 'legacy-product');
assert.equal(accountingBackup.accountingSettings.activeErpWarehouseId, 'WH-LEGACY');
assert.equal(Object.prototype.hasOwnProperty.call(ledgerBackup, 'products'), false,
  'ledger backup must not contain ERP products');

appData.products.push({ id: 'new-accounting-product' });
first.window.saveStoreData();
assert.equal(await first.window.flushStore(), true);
const updatedEnvelope = accountStore.get('accounting_store').get('accounting_payload_v1');
assert.equal(updatedEnvelope.__hasebniAccountingEncrypted, true);

// A second app boot must prefer the independent ERP database over any old
// accounting collections still present in the legacy shared payload.
const secondAppData = {
  customers: [{ id: 'ledger-customer-2' }],
  transactions: [{ id: 'ledger-tx-2', amount: 5 }],
  settings: { shopName: 'Test Store', activeErpWarehouseId: 'WH-MAIN' },
  products: [],
  purchases: [],
  cashMovements: []
};
const second = createContext(indexedDB, secondAppData);
await second.window.__hasebniAccountingReadyPromise;
secondAppData.products = [{ id: 'stale-main-store-product' }];
secondAppData.settings.activeErpWarehouseId = 'WH-STALE';
second.window.__hasebniDataReadyPromise = Promise.resolve(true);
await second.window.__hasebniDataReadyPromise;
assert.equal(secondAppData.products[0].id, 'legacy-product',
  'main Hasebni payload must not overwrite the independent accounting database');
assert.equal(secondAppData.settings.activeErpWarehouseId, 'WH-LEGACY');

// Verify the exact screenshot glyphs in initial and dynamically inserted text.
assert.equal(second.window.__hasebniNormalizeBrokenGlyph('n/n/Account'), 'Account');
assert.equal(second.window.__hasebniNormalizeBrokenGlyph(brokenBackslashToken + 'Account'), 'Account');
assert.equal(second.textNode.nodeValue.includes('n/n/'), false,
  'initial visible text scan must remove n/n/');
assert.equal(second.textNode.nodeValue.includes(brokenBackslashToken), false,
  'initial visible text scan must remove the backslash-corrupted token');
const dynamicText = {
  nodeType: 3,
  nodeValue: 'Late text n/n/ and ' + brokenBackslashToken + ' glyph',
  parentElement: { tagName: 'SPAN' }
};
second.observer().callback([{ type: 'childList', addedNodes: [dynamicText] }]);
assert.equal(dynamicText.nodeValue.includes('n/n/'), false,
  'dynamically inserted text must also remove n/n/');
assert.equal(dynamicText.nodeValue.includes(brokenBackslashToken), false,
  'dynamically inserted text must also remove the backslash-corrupted token');

console.log('PASS: accounting database is separate, encrypted, migrated, and restored independently.');
console.log('PASS: accounting properties are excluded from the Hasebni master JSON payload.');
console.log('PASS: scoped accounting backup includes ERP records; ledger backup excludes them.');
console.log('PASS: existing independent accounting data wins over stale legacy shared data.');
console.log('PASS: n/n/ is removed from initial and dynamically inserted visible text.');
