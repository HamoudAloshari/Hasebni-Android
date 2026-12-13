(()=>{'use strict';
const cap=()=>window.Capacitor;
const native=()=>!!(cap()?.isNativePlatform?.());
const plugin=name=>{try{return cap()?.registerPlugin?.(name)||cap()?.Plugins?.[name]||null}catch{return cap()?.Plugins?.[name]||null}};
const toast=(m,t='حاسبني')=>{try{window.showAppToast?.(m,t)}catch{}};
const wait=async()=>{for(let i=0;i<80;i++){if(cap()?.isNativePlatform&&cap()?.registerPlugin)return true;await new Promise(r=>setTimeout(r,150));}return false;};
async function start(){
 if(!await wait()||!native())return;
 const App=plugin('App'),Contacts=plugin('CapacitorContacts'),Scanner=plugin('CapacitorBarcodeScanner');
 // Native contacts picker: preserve existing customer form and multi-number selection flow.
 window.pickContactForCustomer=async function(){
  try{
   if(!Contacts?.pickContact)throw new Error('لم يتم تحميل إضافة جهات الاتصال');
   const c=await Contacts.pickContact();
   const name=(c?.name?.display||c?.displayName||[c?.name?.given,c?.name?.middle,c?.name?.family].filter(Boolean).join(' ' )||'').trim();
   const nums=[...new Set((c?.phoneNumbers||c?.phones||[]).map(x=>String(x.value||'').trim()).filter(Boolean))];
   const n=document.getElementById('newCustName'),p=document.getElementById('newCustPhone');
   if(n&&name)n.value=name;
   if(p&&nums.length===1)p.value=nums[0];
   else if(p&&nums.length>1){
    const opts=nums.slice(0,8).map(v=>({text:v,bg:'var(--primary-dark)',color:'#FFF',onClick:()=>{p.value=v;}}));
    opts.push({text:'إلغاء'});
    window.showAppDialog?.('اختر الرقم','اختر رقم الهاتف المطلوب لهذا الاسم:',opts);
   }
   if(name||nums.length)toast('تم استيراد بيانات جهة الاتصال.','جهات الاتصال');
   else toast('جهة الاتصال المختارة لا تحتوي اسماً أو رقم هاتف.','جهات الاتصال');
  }catch(e){if(!/cancel|abort/i.test(String(e?.message||e)))toast('تعذر قراءة جهة الاتصال: '+(e?.message||e),'جهات الاتصال');}
 };
 // Native barcode scanning avoids WebView getUserMedia / BarcodeDetector limitations.
 if(Scanner?.scanBarcode){
  window.hasebniStartAuditScanner=async function(){
   const modal=document.getElementById('hasebniAuditScanModal'),status=document.getElementById('hasebniAuditScanStatus');
   modal?.classList.add('open');modal?.setAttribute('aria-hidden','false');
   if(status)status.textContent='جارٍ فتح قارئ الباركود بالكاميرا…';
   try{
    const result=await Scanner.scanBarcode({hint:17,scanInstructions:'وجّه الكاميرا نحو باركود الصنف',scanButton:true,scanText:'مسح',cameraDirection:1,scanOrientation:3,android:{scanningLibrary:'zxing'}});
    const code=String(result?.ScanResult||result?.scanResult||'').trim();
    window.hasebniStopAuditScanner?.();
    if(code&&typeof window.selectAuditBarcode==='function')window.selectAuditBarcode(code);
    else if(code){const input=document.getElementById('hasebniAuditBarcodeInput');if(input){input.value=code;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}}
    else toast('لم يتم التقاط باركود.','قارئ الباركود');
   }catch(e){window.hasebniStopAuditScanner?.();if(!/cancel|abort/i.test(String(e?.message||e)))toast('تعذر تشغيل قارئ الباركود: '+(e?.message||e),'الكاميرا');}
  };
 }
 // Native image capture/picker for all existing receipt, customer photo and logo inputs.
 const Camera=plugin('Camera');
 if(Camera?.getPhoto){
  document.addEventListener('click',async ev=>{
   const input=ev.target?.closest?.('input[type="file"][accept*="image"]');
   if(!input||input.dataset.nativeCameraBusy==='1')return;
   ev.preventDefault();ev.stopImmediatePropagation();input.dataset.nativeCameraBusy='1';
   try{
    const photo=await Camera.getPhoto({quality:88,allowEditing:false,resultType:'dataUrl',source:0,promptLabelHeader:'اختيار صورة',promptLabelPhoto:'من المعرض',promptLabelPicture:'من الكاميرا'});
    if(!photo?.dataUrl)return;
    const response=await fetch(photo.dataUrl),blob=await response.blob();
    const file=new File([blob],'hasebni-'+Date.now()+'.'+(blob.type.split('/')[1]||'jpg'),{type:blob.type||'image/jpeg'});
    const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
   }catch(e){if(!/cancel|abort/i.test(String(e?.message||e)))toast('تعذر فتح الكاميرا أو المعرض: '+(e?.message||e),'الصور');}
   finally{input.dataset.nativeCameraBusy='';}
  },true);
 }
 // Android hardware back: unwind one visible layer/route at a time; never close the app while a route remains.
 if(App?.addListener){
  await App.addListener('backButton',async()=>{
   const drawer=document.getElementById('sideDrawer'),overlay=document.getElementById('drawerOverlay');
   if(drawer?.classList.contains('open')||overlay?.classList.contains('active')){try{window.closeDrawerMenu?.()}catch{}return;}
   const scanner=document.getElementById('hasebniAuditScanModal');
   if(scanner?.classList.contains('open')){window.hasebniStopAuditScanner?.();return;}
   const overlays=[...document.querySelectorAll('.app-popup-modal,.modal-overlay,.custom-dialog-overlay')].filter(el=>{
    const st=getComputedStyle(el);return st.display!=='none'&&st.visibility!=='hidden'&&(el.classList.contains('open')||st.display==='flex'||st.display==='block');
   }).sort((a,b)=>Number(getComputedStyle(b).zIndex||0)-Number(getComputedStyle(a).zIndex||0));
   if(overlays.length){if(typeof window.popNav==='function')window.popNav();else overlays[0].style.display='none';return;}
   const ledger=document.getElementById('customerLedgerModal');
   if(ledger&&getComputedStyle(ledger).display!=='none'){window.popNav?.();return;}
   if(typeof window.popNav==='function'&&window.history.length>1){window.popNav();return;}
   // Keep the app resident in background instead of unexpectedly exiting.
   try{await App.minimizeApp()}catch{}
  });
 }
 window.__HASEBNI_NATIVE_CAPABILITIES__={biometric:!!plugin('NativeBiometric'),contacts:!!Contacts,barcode:!!Scanner,backButton:!!App};
 console.info('Hasebni native capabilities',window.__HASEBNI_NATIVE_CAPABILITIES__);
}
start().catch(e=>console.error('Hasebni native bridge',e));
})();