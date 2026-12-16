import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Contacts } from '@capacitor/contacts';
import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { Printer } from '@capgo/capacitor-printer';
import * as ZXingBrowser from '@zxing/browser';
import { BrowserMultiFormatReader } from '@zxing/browser';

const HasebniPdfOpener = registerPlugin('HasebniPdfOpener');
const HasebniWhatsApp = registerPlugin('HasebniWhatsApp');
const HasebniGoogleAuth = registerPlugin('HasebniGoogleAuth');

// Expose the real imported Capacitor plugin proxies to the legacy V7.5 code.
// Its nativePlugin() resolver is patched during the build to use this registry.
window.__hasebniNativePlugins = {
  App,
  Browser,
  Contacts,
  Filesystem,
  Share,
  SpeechRecognition,
  NativeBiometric,
  Printer,
  HasebniPdfOpener,
  HasebniWhatsApp,
  HasebniGoogleAuth
};

// Keep the legacy V7.5 ZXing fallback available as well.
window.ZXingBrowser = ZXingBrowser;

// Polyfill BarcodeDetector in Android WebView with the bundled ZXing decoder.
// V7.5 calls detect(video) repeatedly while it owns the camera preview.
if (!('BarcodeDetector' in window)) {
  const supportedFormats = ['aztec','codabar','code_39','code_93','code_128','data_matrix','ean_8','ean_13','itf','pdf417','qr_code','upc_a','upc_e'];
  window.BarcodeDetector = class HasebniBarcodeDetector {
    static async getSupportedFormats() { return supportedFormats.slice(); }
    constructor(options = {}) {
      this.reader = new BrowserMultiFormatReader();
      this.formats = Array.isArray(options.formats) && options.formats.length ? options.formats : supportedFormats;
    }
    async detect(video) {
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return [];
      try {
        const result = this.reader.decode(video);
        return [{ rawValue: result.getText(), format: String(result.getBarcodeFormat?.() || '') }];
      } catch (_) { return []; }
    }
  };
}

// Adapt the native Contacts result to the Contact Picker API shape used by V7.5.
try {
  Object.defineProperty(navigator, 'contacts', {
    configurable: true,
    value: {
      getProperties: async () => ['name', 'tel'],
      select: async () => {
        const result = await Contacts.pickContact();
        if (!result) return [];
        const name = result.name || {};
        const fullName = result.displayName ||
          name.formatted ||
          [name.givenName, name.middleName, name.familyName].filter(Boolean).join(' ');
        const phones = (result.phoneNumbers || result.phones || [])
          .map(item => item.value || item.number || '')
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

// Keep barcode scanning inside the original Hasebni camera modal.
// The V7.5 scanner already owns the live camera preview and decoding loop.
// Do NOT replace it with Google's separate Code Scanner activity.

const isNative = !!(window.Capacitor?.isNativePlatform?.());
if (isNative && Printer?.printWebView) {
  window.print = function hasebniNativePrint() {
    const name = String(document.title || 'حاسبني').slice(0, 120);
    return Printer.printWebView({ name }).then(() => {
      // Match the browser afterprint lifecycle so legacy print screens release
      // their temporary DOM only after Android's PrintManager is closed.
      window.dispatchEvent(new Event('afterprint'));
      return true;
    }).catch(error => {
      console.error('Hasebni native print failed:', error);
      window.showAppToast?.(
        'تعذرت الطباعة: ' + (error?.message || String(error)),
        'الطباعة'
      );
      window.dispatchEvent(new Event('afterprint'));
      return false;
    });
  };
}

// Android hardware Back should close the current topmost V7.5 modal/screen first.
App.addListener('backButton', () => {
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}).catch(error => console.warn('Hasebni back handler:', error));

window.__hasebniNativeBridgeReady = true;


// Native camera torch control for the existing V7.5 scanner.
window.__hasebniBarcodeTrack = window.__hasebniBarcodeTrack || null;
window.__hasebniEnableBarcodeTorch = async function (enabled = true) {
  const button = document.getElementById('erpBarcodeTorchBtn');
  // Resolve the active camera track from the scanner preview; the legacy
  // scanner owns getUserMedia and may replace its stream after camera changes.
  const video = document.getElementById('erpBarcodeVideo');
  const streamTrack = video?.srcObject?.getVideoTracks?.()[0] || null;
  const track = streamTrack || window.__hasebniBarcodeTrack;
  if (streamTrack) window.__hasebniBarcodeTrack = streamTrack;
  if (!track || !track.applyConstraints) return false;
  try {
    const capabilities = track.getCapabilities ? track.getCapabilities() : {};
    if (!capabilities.torch) {
      if (button) button.style.display = 'none';
      return false;
    }
    await track.applyConstraints({ advanced: [{ torch: !!enabled }] });
    if (button) {
      button.style.display = 'inline-flex';
      button.setAttribute('aria-label', enabled ? 'إيقاف الكشاف' : 'تشغيل الكشاف');
      button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
    return true;
  } catch (error) {
    console.warn('Hasebni camera torch:', error);
    return false;
  }
};
window.erpToggleBarcodeTorch = async function () {
  const button = document.getElementById('erpBarcodeTorchBtn');
  const enabled = button?.getAttribute('aria-pressed') !== 'true';
  await window.__hasebniEnableBarcodeTorch(enabled);
};
