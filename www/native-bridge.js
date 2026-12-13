import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Contacts } from '@capacitor/contacts';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

window.__hasebniNativePlugins = {
  App, Browser, Contacts, NativeBiometric, BarcodeScanner
};

// Adapt the native Capacitor Contacts result to the Contact Picker API shape
// already consumed by the original Hasebni customer form.
try {
  Object.defineProperty(navigator, 'contacts', {
    configurable: true,
    value: {
      getProperties: async () => ['name', 'tel'],
      select: async () => {
        const c = await Contacts.pickContact();
        if (!c) return [];
        const structuredName = c.name || {};
        const fullName = c.displayName ||
          structuredName.formatted ||
          [structuredName.givenName, structuredName.middleName, structuredName.familyName]
            .filter(Boolean).join(' ');
        const phones = (c.phoneNumbers || c.phones || [])
          .map(p => p.value || p.number || '')
          .filter(Boolean);
        return [{
          name: fullName ? [String(fullName)] : [],
          tel: phones.map(String)
        }];
      }
    }
  });
  Object.defineProperty(window, 'ContactsManager', {
    configurable: true,
    value: function ContactsManager() {}
  });
} catch (error) {
  console.warn('Hasebni native contacts bridge:', error);
}

let barcodeInstallListener = null;
let barcodeInstallMessageShown = false;

async function ensureGoogleBarcodeModule(status) {
  const state = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (state.available) return true;

  if (!barcodeInstallListener) {
    barcodeInstallListener = await BarcodeScanner.addListener(
      'googleBarcodeScannerModuleInstallProgress',
      event => {
        const progress = Number(event?.progress || 0);
        if (status) status.textContent = progress > 0
          ? 'جارٍ تجهيز قارئ الباركود: ' + Math.round(progress) + '%'
          : 'جارٍ تجهيز قارئ الباركود من Google...';
      }
    );
  }

  if (!barcodeInstallMessageShown) {
    barcodeInstallMessageShown = true;
    if (status) status.textContent = 'يتم تنزيل مكوّن قارئ الباركود لأول مرة. انتظر قليلاً ثم اضغط مسح مرة أخرى.';
  }

  await BarcodeScanner.installGoogleBarcodeScannerModule();
  return false;
}

window.hasebniNativeScanBarcode = async status => {
  const supported = await BarcodeScanner.isSupported();
  if (!supported?.supported) {
    throw new Error('قارئ الباركود غير مدعوم على هذا الجهاز.');
  }

  const ready = await ensureGoogleBarcodeModule(status);
  if (!ready) return '';

  const result = await BarcodeScanner.scan({
    formats: [
      BarcodeFormat.Ean13, BarcodeFormat.Ean8,
      BarcodeFormat.UpcA, BarcodeFormat.UpcE,
      BarcodeFormat.Code128, BarcodeFormat.Code39,
      BarcodeFormat.Itf, BarcodeFormat.QrCode
    ],
    autoZoom: true
  });
  return result?.barcodes?.[0]?.rawValue || '';
};

function deliverNativeBarcode(value) {
  const code = String(value || '').trim();
  if (!code) return;
  if (typeof window.__hasebniNativeBarcodeResult === 'function') {
    window.__hasebniNativeBarcodeResult(code);
  } else {
    console.error('Hasebni: original barcode result handler is not available.');
    window.showAppToast?.('تعذر ربط نتيجة الباركود بالفاتورة. أعد فتح شاشة الفاتورة.', 'الباركود');
  }
}

// Use the original V7.5 barcode result handler, not a guessed input ID.
// It handles invoice lines, product creation and unit barcodes itself.
const originalBarcodeStart = window.erpStartBarcodeCamera;
window.erpStartBarcodeCamera = async () => {
  if (!window.Capacitor?.isNativePlatform?.()) {
    return originalBarcodeStart?.();
  }

  const status = document.getElementById('erpBarcodeScanStatus');
  const modal = document.getElementById('erpBarcodeScannerModal');
  try {
    if (modal) modal.style.display = 'flex';
    if (status) status.textContent = 'جارٍ فتح قارئ الباركود...';
    const code = await window.hasebniNativeScanBarcode(status);
    if (code) deliverNativeBarcode(code);
    else if (status && !status.textContent.includes('تنزيل') &&
             !status.textContent.includes('تجهيز')) {
      status.textContent = 'لم يتم التقاط رمز. اضغط مسح مرة أخرى.';
    }
  } catch (error) {
    console.error('Hasebni barcode scan:', error);
    if (status) status.textContent = error?.message || 'تعذر تشغيل قارئ الباركود.';
    else window.showAppToast?.(error?.message || 'تعذر تشغيل قارئ الباركود.', 'الباركود');
  }
};

// ML Kit may return the scan result after Android restores the activity.
App.addListener('appRestoredResult', event => {
  if (event?.pluginId !== 'BarcodeScanner' || event?.methodName !== 'scan') return;
  if (event.success) {
    deliverNativeBarcode(event.data?.barcodes?.[0]?.rawValue || '');
  } else {
    window.showAppToast?.(event.error?.message || 'تعذر استعادة نتيجة الباركود.', 'الباركود');
  }
}).catch(error => console.warn('Hasebni restored scan listener:', error));

// The existing app popstate handler closes exactly one topmost modal/screen.
// Forward Android's hardware Back to that handler instead of exiting the activity.
App.addListener('backButton', () => {
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}).catch(error => console.warn('Hasebni back handler:', error));

// The storage warning is suppressed by the native-preparation patch only in the
// native Android build. Web/PWA keeps the browser warning and diagnostics.
window.__hasebniNativeBridgeReady = true;
