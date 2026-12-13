import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Contacts } from '@capacitor/contacts';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';
window.__hasebniNativePlugins = { App, Browser, Contacts, NativeBiometric, BarcodeScanner };
function contactShape(c) {
 const name=[c?.givenName,c?.middleName,c?.familyName].filter(Boolean).join(' ').trim()||c?.displayName||'';
 const tel=(c?.phones||[]).map(p=>p.number||p.value||'').filter(Boolean);
 return {name:name?[name]:[],tel};
}
try {
 Object.defineProperty(navigator,'contacts',{configurable:true,value:{
  getProperties:async()=>['name','tel'],
  select:async()=>{const r=await Contacts.pickContact();return [contactShape(r?.contact||r)];}
 }});
 Object.defineProperty(window,'ContactsManager',{configurable:true,value:function ContactsManager(){}});
} catch(e){console.warn('Contacts bridge',e);}
window.hasebniNativeScanBarcode=async()=>{
 const s=await BarcodeScanner.isSupported();
 if(!s?.supported) throw new Error('قارئ الباركود غير مدعوم على هذا الجهاز.');
 const m=await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
 if(!m?.available){await BarcodeScanner.installGoogleBarcodeScannerModule();throw new Error('يجري تثبيت قارئ Google؛ أعد المحاولة بعد اكتماله.');}
 const r=await BarcodeScanner.scan({formats:[BarcodeFormat.Ean13,BarcodeFormat.Ean8,BarcodeFormat.UpcA,BarcodeFormat.UpcE,BarcodeFormat.Code128,BarcodeFormat.Code39,BarcodeFormat.Itf,BarcodeFormat.QrCode],autoZoom:true});
 return r.barcodes?.[0]?.rawValue||'';
};
App.addListener('backButton',()=>window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}))).catch(console.warn);
