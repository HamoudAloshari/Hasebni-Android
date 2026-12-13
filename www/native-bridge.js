import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Contacts } from '@capacitor/contacts';
import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { Printer } from '@capgo/capacitor-printer';
import * as ZXingBrowser from '@zxing/browser';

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
  Printer
};

// Bundle ZXing into the APK so barcode scanning does not depend on a CDN.
window.ZXingBrowser = ZXingBrowser;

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
  const originalPrint = window.print?.bind(window);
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
