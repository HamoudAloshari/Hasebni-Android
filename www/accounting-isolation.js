/* Hasebni accounting data isolation — separate encrypted IndexedDB database. */
(() => {
  'use strict';

  const DB_NAME = 'Hasebni_Accounting_Vault';
  const DB_VERSION = 1;
  const STORE_NAME = 'accounting_store';
  const PAYLOAD_KEY = 'accounting_payload_v1';
  const CRYPTO_KEY = 'accounting_aes_key_v1';

  // These collections belong to the accounting/ERP area. The main customer
  // ledger collections (customers/transactions) are intentionally not moved
  // here yet because existing ERP invoice/journal flows post linked entries to
  // that ledger. Those existing links are preserved rather than silently broken.
  const RECORD_KEYS = [
    'quotations', 'products', 'purchases', 'cashSales', 'expenses',
    'cashMovements', 'salesInvoices', 'inventoryAudits', 'auditLog',
    'erpInvoices', 'journalEntries', 'purchaseOrders', 'financialAccounts',
    'erpCustomers', 'erpSuppliers', 'erpProducts', 'erpExpenses',
    'erpPayments', 'erpReceipts', 'erpVouchers', 'erpJournalEntries',
    'erpInventory', 'erpStockMovements', 'erpVoidedInvoices', 'erpUsers',
    'warehouses', 'warehouseOps', 'annualClosings', 'generalLedgerEntries',
    'inventoryLots', 'accounts', 'chartOfAccounts', 'erpInvoiceRevisions',
    'erpRecurringExpenses', 'erpCheques', 'erpNotes'
  ];
  const ACCOUNTING_SETTING_KEYS = ['activeErpWarehouseId'];

  if (typeof appData === 'undefined' || !appData || typeof appData !== 'object') {
    console.error('[Hasebni] Accounting isolation could not find appData.');
    return;
  }
  if (window.__hasebniAccountingIsolationInstalled) return;
  window.__hasebniAccountingIsolationInstalled = true;

  const state = {
    records: Object.create(null),
    settings: Object.create(null),
    bootHydrating: true,
    hasStoredPayload: false,
    ready: false,
    failed: false,
    error: null,
    dbPromise: null,
    saveQueue: Promise.resolve(true),
    lastSaveOk: true,
    migrated: false
  };

  function clone(value) {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
  }
  function notify(message) {
    try {
      if (typeof window.showAppToast === 'function') {
        window.showAppToast(message, 'فصل بيانات المحاسبي');
      } else {
        console.warn('[Hasebni accounting isolation]', message);
      }
    } catch (_) {}
  }
  function requestValue(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
    });
  }
  function openDb() {
    if (state.dbPromise) return state.dbPromise;
    state.dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is unavailable'));
        return;
      }
      let settled = false;
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => {
        if (settled) {
          try { request.result.close(); } catch (_) {}
          return;
        }
        settled = true;
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch (_) {}
          state.dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        reject(request.error || new Error('Could not open accounting database'));
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true;
        reject(new Error('Accounting database upgrade is blocked by another session'));
      };
      setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Timed out opening accounting database'));
        }
      }, 10000);
    }).catch(error => {
      state.dbPromise = null;
      throw error;
    });
    return state.dbPromise;
  }
  async function readRecord(key) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    return requestValue(tx.objectStore(STORE_NAME).get(key));
  }
  async function writeRecord(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Accounting database write failed'));
      tx.onabort = () => reject(tx.error || new Error('Accounting database write aborted'));
    });
  }
  function toBase64(bytes) {
    let binary = '';
    const data = new Uint8Array(bytes);
    for (let i = 0; i < data.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }
  function fromBase64(value) {
    const binary = atob(String(value || ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  async function getCryptoKey(create) {
    const existing = await readRecord(CRYPTO_KEY);
    if (existing) {
      if (existing.type !== 'secret' || !existing.algorithm || existing.algorithm.name !== 'AES-GCM') {
        throw new Error('Accounting encryption key is invalid; saved data was not changed');
      }
      return existing;
    }
    if (!create) return null;
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('WebCrypto AES-GCM is unavailable');
    }
    const key = await window.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
    await writeRecord(CRYPTO_KEY, key);
    return key;
  }
  async function encryptPayload(payload) {
    const key = await getCryptoKey(true);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return {
      __hasebniAccountingEncrypted: true,
      version: 1,
      algorithm: 'AES-GCM-256',
      iv: toBase64(iv),
      cipher: toBase64(cipher),
      savedAt: Date.now()
    };
  }
  async function decryptPayload(envelope) {
    if (!envelope || envelope.__hasebniAccountingEncrypted !== true ||
        envelope.version !== 1 || envelope.algorithm !== 'AES-GCM-256' ||
        !envelope.iv || !envelope.cipher) {
      throw new Error('Accounting database record format is invalid; data was not overwritten');
    }
    const key = await getCryptoKey(false);
    if (!key) throw new Error('Accounting encryption key is missing; data was not overwritten');
    const plain = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.cipher)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }
  function normalizePayload(payload) {
    if (!payload || typeof payload !== 'object' || payload.version !== 1 ||
        !payload.records || typeof payload.records !== 'object') {
      throw new Error('Accounting data payload is incomplete; data was not overwritten');
    }
    const records = Object.create(null);
    for (const key of RECORD_KEYS) {
      const value = payload.records[key];
      records[key] = Array.isArray(value) ? value : [];
    }
    const settings = Object.create(null);
    for (const key of ACCOUNTING_SETTING_KEYS) {
      settings[key] = payload.settings && Object.prototype.hasOwnProperty.call(payload.settings, key)
        ? payload.settings[key] : '';
    }
    return { records, settings };
  }
  function bindRecordProperties(target) {
    for (const key of RECORD_KEYS) {
      const descriptor = Object.getOwnPropertyDescriptor(target, key);
      if (descriptor && descriptor.get && descriptor.get.__hasebniAccountingGetter) continue;
      if (descriptor && Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        if (!(state.bootHydrating && state.hasStoredPayload)) {
          state.records[key] = descriptor.value;
        }
        try { delete target[key]; } catch (_) {}
      }
      const getter = function () { return state.records[key]; };
      getter.__hasebniAccountingGetter = true;
      Object.defineProperty(target, key, {
        configurable: true,
        enumerable: false,
        get: getter,
        set(value) {
          if (state.bootHydrating && state.hasStoredPayload) return;
          state.records[key] = value;
          if (!state.bootHydrating) enqueueSave();
        }
      });
    }
  }
  function bindAccountingSettings(settingsObject) {
    if (!settingsObject || typeof settingsObject !== 'object') return;
    for (const key of ACCOUNTING_SETTING_KEYS) {
      const descriptor = Object.getOwnPropertyDescriptor(settingsObject, key);
      if (descriptor && descriptor.get && descriptor.get.__hasebniAccountingGetter) continue;
      if (descriptor && Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        if (!(state.bootHydrating && state.hasStoredPayload)) {
          state.settings[key] = descriptor.value;
        }
        try { delete settingsObject[key]; } catch (_) {}
      }
      const getter = function () { return state.settings[key]; };
      getter.__hasebniAccountingGetter = true;
      Object.defineProperty(settingsObject, key, {
        configurable: true,
        enumerable: false,
        get: getter,
        set(value) {
          if (state.bootHydrating && state.hasStoredPayload) return;
          state.settings[key] = value;
          if (!state.bootHydrating) enqueueSave();
        }
      });
    }
  }
  function bindAppData(target) {
    if (!target || typeof target !== 'object') return;
    bindRecordProperties(target);
    let settingsObject = target.settings && typeof target.settings === 'object' ? target.settings : {};
    bindAccountingSettings(settingsObject);
    const current = Object.getOwnPropertyDescriptor(target, 'settings');
    if (!(current && current.get && current.get.__hasebniAccountingSettingsRoot)) {
      const getter = function () { return settingsObject; };
      getter.__hasebniAccountingSettingsRoot = true;
      Object.defineProperty(target, 'settings', {
        configurable: true,
        enumerable: true,
        get: getter,
        set(value) {
          settingsObject = value && typeof value === 'object' ? value : {};
          bindAccountingSettings(settingsObject);
        }
      });
    }
  }
  function payloadSnapshot() {
    const records = Object.create(null);
    for (const key of RECORD_KEYS) records[key] = clone(state.records[key] || []);
    const settings = Object.create(null);
    for (const key of ACCOUNTING_SETTING_KEYS) settings[key] = state.settings[key] ?? '';
    return { version: 1, savedAt: Date.now(), records, settings };
  }
  async function persistNow() {
    if (!state.ready || state.failed) return false;
    try {
      const envelope = await encryptPayload(payloadSnapshot());
      await writeRecord(PAYLOAD_KEY, envelope);
      state.lastSaveOk = true;
      return true;
    } catch (error) {
      state.lastSaveOk = false;
      state.error = error;
      console.error('[Hasebni] Accounting database save failed', error);
      if (!state.saveFailureNotified) {
        state.saveFailureNotified = true;
        notify('تعذر تأكيد حفظ بيانات حاسبني المحاسبي في قاعدته المستقلة. لا تغلق التطبيق قبل تصدير نسخة احتياطية والتحقق من التخزين.');
      }
      return false;
    }
  }
  function enqueueSave() {
    if (state.bootHydrating) return state.saveQueue;
    state.saveQueue = state.saveQueue
      .catch(() => false)
      .then(() => persistNow());
    return state.saveQueue;
  }
  async function loadAccountingDatabase() {
    try {
      const envelope = await readRecord(PAYLOAD_KEY);
      if (envelope != null) {
        const payload = await decryptPayload(envelope);
        const normalized = normalizePayload(payload);
        state.records = normalized.records;
        state.settings = normalized.settings;
        state.hasStoredPayload = true;
      }
      state.ready = true;
      return true;
    } catch (error) {
      state.failed = true;
      state.error = error;
      // Fail closed: do not import an older shared snapshot over a separate
      // accounting database that could not be read or decrypted.
      state.hasStoredPayload = true;
      console.error('[Hasebni] Accounting database could not be opened', error);
      notify('تعذر فتح قاعدة بيانات حاسبني المحاسبي. لم نغيّر النسخة السابقة ولم ندمج بيانات حاسبني فيها.');
      return false;
    }
  }

  bindAppData(appData);
  const readyPromise = loadAccountingDatabase();
  window.__hasebniAccountingReadyPromise = readyPromise;

  // The main store hydration must wait for the separate accounting vault.
  const rawIdbGetSafe = window.idbGetSafe;
  if (typeof rawIdbGetSafe === 'function') {
    window.idbGetSafe = async function (key) {
      if (key === 'master_payload') await readyPromise;
      return rawIdbGetSafe.apply(this, arguments);
    };
  }

  // The app assigns this promise during startup. Intercept its completion so
  // legacy ERP collections are migrated once, after the old payload is loaded.
  let dataReadyValue = null;
  const preExistingDataReadyPromise = window.__hasebniDataReadyPromise || null;
  try {
    Object.defineProperty(window, '__hasebniDataReadyPromise', {
      configurable: true,
      enumerable: true,
      get() { return dataReadyValue; },
      set(value) {
        dataReadyValue = Promise.resolve(value).then(async result => {
          state.bootHydrating = false;
          bindAppData(appData);
          if (state.ready && !state.failed && !state.hasStoredPayload && !state.migrated) {
            state.migrated = true;
            const ok = await enqueueSave();
            if (!ok) notify('لم نتمكن من تثبيت بيانات المحاسبي في قاعدة التخزين المستقلة. احتفظ بنسخة احتياطية قبل متابعة العمل.');
          }
          return result;
        });
      }
    });
    if (preExistingDataReadyPromise) window.__hasebniDataReadyPromise = preExistingDataReadyPromise;
  } catch (error) {
    console.error('[Hasebni] Could not guard the startup data promise', error);
  }

  // All subsequent saves keep accounting fields out of the Hasebni master
  // payload and flush the independent encrypted accounting payload as well.
  const rawSaveStoreData = window.saveStoreData;
  if (typeof rawSaveStoreData === 'function') {
    window.saveStoreData = function () {
      bindAppData(appData);
      const result = rawSaveStoreData.apply(this, arguments);
      if (!state.bootHydrating) enqueueSave();
      return result;
    };
  }
  const rawFlushStore = window.flushStore;
  if (typeof rawFlushStore === 'function') {
    window.flushStore = async function () {
      let ledgerOk = false;
      try { ledgerOk = (await rawFlushStore.apply(this, arguments)) === true; } catch (_) {}
      let accountingOk = false;
      try { accountingOk = (await state.saveQueue) === true; } catch (_) {}
      return ledgerOk && accountingOk;
    };
  }

  // Scoped backup payloads use the correct independent collection source.
  const rawBuildExportData = window.buildExportData;
  if (typeof rawBuildExportData === 'function') {
    window.buildExportData = function (kind) {
      const output = rawBuildExportData.apply(this, arguments);
      if (kind === 'accounting' && output && typeof output === 'object') {
        for (const key of RECORD_KEYS) output[key] = clone(state.records[key] || []);
        output.accountingSettings = clone(state.settings);
      }
      return output;
    };
  }
  const rawApplyScopedBackup = window.applyScopedBackup;
  if (typeof rawApplyScopedBackup === 'function') {
    window.applyScopedBackup = async function (backup) {
      if (!backup || backup.backupType !== 'accounting') {
        return rawApplyScopedBackup.apply(this, arguments);
      }
      const normalized = clone(backup);
      for (const key of RECORD_KEYS) {
        if (!Array.isArray(normalized[key])) normalized[key] = clone(state.records[key] || []);
      }
      if (!normalized.accountingSettings || typeof normalized.accountingSettings !== 'object') {
        normalized.accountingSettings = clone(state.settings);
      }
      const result = await rawApplyScopedBackup.call(this, normalized);
      for (const key of RECORD_KEYS) state.records[key] = clone(normalized[key] || []);
      for (const key of ACCOUNTING_SETTING_KEYS) {
        state.settings[key] = normalized.accountingSettings[key] ?? '';
      }
      bindAppData(appData);
      await enqueueSave();
      return result;
    };
  }
  const rawNormalizeLegacy = window.normalizeLegacyLedgerBackup;
  if (typeof rawNormalizeLegacy === 'function') {
    window.normalizeLegacyLedgerBackup = function (backup) {
      const normalized = rawNormalizeLegacy.apply(this, arguments);
      if (normalized && normalized.backupType === 'ledger') {
        for (const key of RECORD_KEYS) delete normalized[key];
        delete normalized.accountingSettings;
      }
      return normalized;
    };
  }

  window.__hasebniAccountingStorageStatus = function () {
    return {
      database: DB_NAME,
      ready: state.ready,
      failed: state.failed,
      migrated: state.migrated,
      separatePayloadLoaded: state.hasStoredPayload,
      lastSaveOk: state.lastSaveOk,
      error: state.error ? String(state.error.message || state.error) : null
    };
  };

  // Remove the exact broken glyph from visible text, including dynamically
  // inserted text. Writes occur only when the token exists, avoiding observer loops.
  const normalizeBrokenGlyph = value => String(value == null ? '' : value).replace(/n\/n\//g, '');
  window.__hasebniNormalizeBrokenGlyph = normalizeBrokenGlyph;
  function cleanVisibleText(root) {
    if (!root || !document.createTreeWalker) return 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (parent && /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/i.test(parent.tagName)) continue;
      if (node.nodeValue && node.nodeValue.includes('n/n/')) nodes.push(node);
    }
    let removed = 0;
    for (const textNode of nodes) {
      const before = textNode.nodeValue;
      const after = normalizeBrokenGlyph(before);
      if (after !== before) {
        textNode.nodeValue = after;
        removed += 1;
      }
    }
    return removed;
  }
  function installBrokenGlyphGuard() {
    if (!document.body || window.__hasebniBrokenGlyphObserver) return;
    const initial = cleanVisibleText(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') {
          const node = record.target;
          if (node && node.nodeValue && node.nodeValue.includes('n/n/')) {
            node.nodeValue = normalizeBrokenGlyph(node.nodeValue);
          }
        }
        for (const added of Array.from(record.addedNodes || [])) {
          if (added.nodeType === Node.TEXT_NODE) {
            if (added.nodeValue && added.nodeValue.includes('n/n/')) {
              added.nodeValue = normalizeBrokenGlyph(added.nodeValue);
            }
          } else if (added.nodeType === Node.ELEMENT_NODE) {
            cleanVisibleText(added);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.__hasebniBrokenGlyphObserver = observer;
    window.__hasebniNoBrokenGlyphStatus = {
      installed: true,
      initialTextNodesCleaned: initial,
      token: 'n/n/',
      observerActive: true
    };
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installBrokenGlyphGuard, { once: true });
  } else {
    installBrokenGlyphGuard();
  }
})();