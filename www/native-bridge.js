import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Contacts } from '@capacitor/contacts';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

window.__hasebniNativePlugins = { App, Browser, Contacts, NativeBiometric, BarcodeScanner };

try {
  Object.defineProperty(navigator, 'contacts', { configurable: true, value: {
    getProperties: async () => ['name', 'tel'],
    select: async () => {
      const result = await Contacts.pickContact();
      const c = result?.contact || result;
      const name = [c?.givenName, c?.middleName, c?.familyName].filter(Boolean).join(' ').trim() || c?.displayName || '';
      const tel = (c?.phones || []).map(p => p.number || p.value || '').filter(Boolean);
      return [{ name: name ? [name] : [], tel }];
    }
  }});
  Object.defineProperty(window, 'ContactsManager', { configurable: true, value: function ContactsManager(){} });
} catch (e) { console.warn('Hasebni contacts bridge', e); }

window.hasebniNativeScanBarcode = async () => {
  const supported = await BarcodeScanner.isSupported();
  if (!supported?.supported) throw new Error('قارئ الباركود غير مدعوم على هذا الجهاز.');
  const module = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (!module?.available) {
    await BarcodeScanner.installGoogleBarcodeScannerModule();
    throw new Error('يجري تثبيت قارئ Google؛ أعد المحاولة بعد اكتماله.');
  }
  const result = await BarcodeScanner.scan({
    formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE,
      BarcodeFormat.Code128, BarcodeFormat.Code39, BarcodeFormat.Itf, BarcodeFormat.QrCode],
    autoZoom: true
  });
  return result.barcodes?.[0]?.rawValue || '';
};

// Android hardware Back maps to the existing one-level popstate/navStack handler.
App.addListener('backButton', () => {
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}).catch(err => console.warn('Hasebni back handler', err));

// Use the native ML Kit scanner instead of Chromium BarcodeDetector in Android WebView.
const oldErpScanner = window.erpStartBarcodeCamera;
window.erpStartBarcodeCamera = async () => {
  if (!window.Capacitor?.isNativePlatform?.()) return oldErpScanner?.();
  const status = document.getElementById('erpBarcodeScanStatus');
  try {
    if (status) status.textContent = 'افتح الكاميرا ووجّهها إلى الباركود...';
    const code = await window.hasebniNativeScanBarcode();
    if (!code) { if (status) status.textContent = 'لم يتم التقاط رمز. اضغط إعادة المحاولة.'; return; }
    const input = document.getElementById('erpInvProductSearch');
    if (input) {
      input.value = code;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      window.erpSelectInvoiceProduct?.();
    }
    const modal = document.getElementById('erpBarcodeScannerModal');
    if (modal) modal.style.display = 'none';
  } catch (e) {
    if (status) status.textContent = e?.message || 'تعذر تشغيل قارئ الباركود.';
    else window.showAppToast?.(e?.message || 'تعذر تشغيل قارئ الباركود.', 'الباركود');
  }
};
