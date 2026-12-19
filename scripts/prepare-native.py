from pathlib import Path
import base64
import re

html_path = Path("www/index.html")
html = html_path.read_text(encoding="utf-8")
literal = re.compile(r'atob\("([A-Za-z0-9+/=]+)"\)')
storage_patched = False
barcode_patched = False
native_plugin_patched = False
oauth_lock_patched = False
oauth_redirect_patched = False
oauth_finish_race_patched = False
barcode_camera_verified = False
erp_print_patched = False
speech_locale_patched = False
native_print_fallback_count = 0

def decode_b64(value):
    return base64.b64decode(value).decode("utf-8")

def encode_b64(value):
    return base64.b64encode(value.encode("utf-8")).decode("ascii")

def patch_match(match):
    global storage_patched, barcode_patched, native_plugin_patched, oauth_lock_patched, oauth_redirect_patched, oauth_finish_race_patched, barcode_camera_verified, erp_print_patched, speech_locale_patched, native_print_fallback_count
    try:
        decoded = decode_b64(match.group(1))
    except Exception:
        return match.group(0)

    changed = False

    # Repair a duplicate async modifier that prevents the embedded JavaScript
    # chunk from parsing in Android's WebView.
    if "async async function" in decoded:
        decoded = decoded.replace("async async function", "async function")
        changed = True

    # In a native Capacitor WebView, the app owns a private sandbox.
    # Browser-origin persistent-storage permission is not the app's storage guarantee.
    if "navigator.storage.persisted" in decoded and "hasebni_v73_persist_warned" in decoded:
        old = 'if (persisted !== true && !sessionStorage.getItem("hasebni_v73_persist_warned")) {'
        new = 'if (!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) && persisted !== true && !sessionStorage.getItem("hasebni_v73_persist_warned")) {'
        if old in decoded:
            decoded = decoded.replace(old, new, 1)
            storage_patched = True
            changed = True

    # Resolve actual imported Capacitor plugins first. This connects V7.5's
    # nativePlugin("SpeechRecognition"/"Filesystem"/"Share") calls to real imports.
    if "function nativePlugin(e)" in decoded:
        old_native = "_np[e]=window.Capacitor&&Capacitor.registerPlugin?Capacitor.registerPlugin(e):(Capacitor.Plugins||{})[e]||null"
        new_native = "_np[e]=(window.__hasebniNativePlugins&&window.__hasebniNativePlugins[e])||(window.Capacitor&&Capacitor.registerPlugin?Capacitor.registerPlugin(e):(window.Capacitor&&Capacitor.Plugins||{})[e]||null)"
        if old_native in decoded:
            decoded = decoded.replace(old_native, new_native, 1)
            native_plugin_patched = True
            changed = True

    # Native Google OAuth must not spawn a second browser prompt while a
    # previous prompt is still open or during a short retry cooldown.
    if "function nativeGoogleSignIn(e)" in decoded:
        old_redirect = 'NATIVE_OAUTH_REDIRECT=SITE_URL+"/oauth.html"'
        # Canonical callback is the approved new Netlify site.
        # Netlify must publish the repository's dist output, including www/oauth.html.
        new_redirect = 'NATIVE_OAUTH_REDIRECT="https://guileless-florentine-37d0eb.netlify.app/oauth.html"'
        if old_redirect in decoded:
            decoded = decoded.replace(old_redirect, new_redirect, 1)
            oauth_redirect_patched = True
            changed = True
        old_token_state = 'let googleTokenClient=null,currentGoogleAccessToken=null,tokenExpiryTimestamp=0'
        new_token_state = 'let googleTokenClient=null,currentGoogleAccessToken=null,tokenExpiryTimestamp=0,googleAuthPromise=null'
        if old_token_state in decoded:
            decoded = decoded.replace(old_token_state, new_token_state, 1)

        old_start = 'function nativeGoogleSignIn(e){return new Promise(async(t,n)=>{try{'
        new_start = 'function nativeGoogleSignIn(e){if(googleAuthPromise)return googleAuthPromise;googleAuthPromise=new Promise(async(t,n)=>{try{'
        if old_start in decoded:
            decoded = decoded.replace(old_start, new_start, 1)

        old_cancel_guard = 'const c=(m,p)=>{if(!r){r=!0,timeoutId&&clearTimeout(timeoutId);try{a&&a.remove()}catch{}try{l&&l.remove()}catch{}try{i.close()}catch{}m(p)}}'
        new_cancel_guard = 'const c=(m,p)=>{if(!r){r=!0,timeoutId&&clearTimeout(timeoutId);try{a&&a.remove()}catch{}try{l&&l.remove()}catch{}try{i.close()}catch{}m(p)}}'
        if old_cancel_guard in decoded:
            decoded = decoded.replace(old_cancel_guard, new_cancel_guard, 1)

        # BrowserFinished can fire before Android delivers appUrlOpen for the
        # oauth:// return on a cold Custom Tab session. Give the deep-link event
        # a wider delivery window; the one-shot guard still prevents double resolve.
        browser_finished_pattern = re.compile(r'(l=await i\.addListener\("browserFinished",\(\)=>\{setTimeout\(\(\)=>c\(n,new Error\("[^"]+"\)\),)1500(\)\})')
        # Android may deliver the OAuth deep link after Custom Tab reports finished; keep the callback listener alive for a full 30-second handoff window.
        decoded, browser_finish_count = browser_finished_pattern.subn(r'\g<1>30000\g<2>', decoded, count=1)
        if browser_finish_count:
            oauth_finish_race_patched = True
            changed = True

        old_end = '}catch(o){n(o)}})}function requestGoogleAccountAccess'
        new_end = '}catch(o){n(o)}});googleAuthPromise.then(()=>{googleAuthPromise=null},()=>{googleAuthPromise=null});return googleAuthPromise}function requestGoogleAccountAccess'
        if old_end in decoded:
            decoded = decoded.replace(old_end, new_end, 1)
            oauth_lock_patched = True
            changed = True

    # After an external import, wait for the IndexedDB write to finish before
    # refreshing the visible ledger. This prevents the old in-memory view from
    # winning the race and hiding imported account names until the next launch.
    if "function executeExternalImport()" in decoded:
        old_import_start = 'function executeExternalImport(){'
        new_import_start = 'async function executeExternalImport(){'
        if old_import_start in decoded:
            decoded = decoded.replace(old_import_start, new_import_start, 1)
            changed = True
        old_import_refresh = '}),saveStoreData(),renderAccountList(),checkProLicenseExpiry(),closeModal("externalImportModal")'
        new_import_refresh = '}),saveStoreData(),await flushStore(),typeof window.__hasebniInvalidateLedgerCaches==="function"&&window.__hasebniInvalidateLedgerCaches(),renderAccountList(),typeof updateTotalsDisplay==="function"&&updateTotalsDisplay(),typeof renderCategoryCounters==="function"&&renderCategoryCounters(),checkProLicenseExpiry(),closeModal("externalImportModal")'
        if old_import_refresh in decoded:
            decoded = decoded.replace(old_import_refresh, new_import_refresh, 1)
            changed = True

    # Keep the original V7.5 in-modal camera scanner and its ZXing fallback.
    if ("window.erpStartBarcodeCamera" in decoded and
        "BarcodeDetector" in decoded and "ZXingBrowser" in decoded and
        "getUserMedia" in decoded):
        barcode_camera_verified = True

    # Select an Arabic locale when the device exposes its recognizer list.
    # Some Android versions never resolve getSupportedLanguages(), so cap the wait.
    if "async function startNativeSpeech()" in decoded:
        old_start = 'async function startNativeSpeech(){const e=document.getElementById("voiceSpokenInput"),t=nativePlugin("SpeechRecognition");try{'
        new_start = 'async function startNativeSpeech(){const e=document.getElementById("voiceSpokenInput"),t=nativePlugin("SpeechRecognition");let speechLanguage="ar-YE";try{const langsResult=await Promise.race([t.getSupportedLanguages(),new Promise(resolve=>setTimeout(()=>resolve({languages:[]}),1200))]),langs=Array.isArray(langsResult&&langsResult.languages)?langsResult.languages:[],arabic=langs.find(value=>/^ar(?:-|$)/i.test(String(value)));if(arabic)speechLanguage=String(arabic)}catch{}try{'
        if old_start in decoded:
            decoded = decoded.replace(old_start, new_start, 1)
            decoded, speech_start_count = re.subn(r'language:"ar-YE"', 'language:speechLanguage', decoded, count=2)
            speech_locale_patched = speech_start_count == 2
            changed = True
    # In Android, do not clear the ERP print host after an arbitrary 2.5s.
    # Printer.printWebView resolves on dialog completion and emits afterprint.
    if "function erpDoPrintHost()" in decoded:
        old_print = 'requestAnimationFrame(()=>setTimeout(()=>{try{window.print()}finally{setTimeout(t,2500)}},80))'
        new_print = 'requestAnimationFrame(()=>setTimeout(()=>{if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()){window.print()}else{try{window.print()}finally{setTimeout(t,2500)}}},80))'
        if old_print in decoded:
            decoded = decoded.replace(old_print, new_print, 1)
            erp_print_patched = True
            changed = True

    # Export the original barcode result handler; it already knows how to
    # match product/unit codes and add the item to the current invoice.
    if "function U(t){if(!t||C)return;" in decoded and "erpBarcodeScannerModal" in decoded:
        old = "};let g=null,x=0,_=null"
        new = "};window.__hasebniNativeBarcodeResult=U;let g=null,x=0,_=null"
        if old in decoded:
            decoded = decoded.replace(old, new, 1)
            barcode_patched = True
            changed = True

    # All V7.5 print screens have their own emergency timeout. In Android
    # PrintManager may remain open longer than 30-180 seconds; cleanup must
    # wait for the Printer plugin's afterprint event, not erase the page early.
    if "window.print()" in decoded:
        timer_pattern = re.compile(r'setTimeout\(\s*([A-Za-z_$][\w$]*)\s*,\s*(3e4|12e4|18e4|60000)\s*\)')
        native_check = '(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()?0:'
        def protect_print_timer(timer_match):
            global native_print_fallback_count
            native_print_fallback_count += 1
            return native_check + 'setTimeout(' + timer_match.group(1) + ',' + timer_match.group(2) + '))'
        decoded, timer_count = timer_pattern.subn(protect_print_timer, decoded)
        if timer_count:
            changed = True

    return 'atob("' + (encode_b64(decoded) if changed else match.group(1)) + '")'

html = literal.sub(patch_match, html)

if not storage_patched:
    raise SystemExit("Native storage warning patch was not found; refusing to build an APK with the misleading browser warning.")
if not barcode_patched:
    raise SystemExit("Original barcode result handler was not found; refusing to build with a disconnected scanner.")
if not native_plugin_patched:
    raise SystemExit("V7.5 nativePlugin resolver patch was not found; refusing to build without registered native plugin bindings.")
if not oauth_lock_patched:
    raise SystemExit("Native Google OAuth lock patch was not found; refusing to build with repeated sign-in prompts.")
if not oauth_redirect_patched:
    raise SystemExit("Native Google OAuth callback still points to the old host; refusing to build with the wrong redirect URI.")
if not oauth_finish_race_patched:
    raise SystemExit("Native Google OAuth callback race guard was not applied; refusing to build without the longer deep-link delivery window.")
if not oauth_finish_race_patched:
    raise SystemExit("Native Google OAuth browser-finish race guard was not applied; refusing to ship the 1.5-second false-failure window.")
if not barcode_camera_verified:
    raise SystemExit("Original in-app camera scanner path was not found; refusing to replace it with an external scanner activity.")
if not erp_print_patched:
    raise SystemExit("ERP native print lifecycle patch was not found; refusing to use the web-only cleanup timer on Android.")
if not speech_locale_patched:
    raise SystemExit("Native Arabic speech locale fallback patch was not found; refusing to ship a fixed unsupported speech locale.")
if native_print_fallback_count < 8:
    raise SystemExit(f"Native print cleanup timers were not protected; expected at least 8 fallback timers, found {native_print_fallback_count}.")

module_tag = '<script type="module" src="/native-bridge.js"></script>'
if module_tag not in html:
    if "</body>" not in html.lower():
        raise SystemExit("Cannot find </body> in www/index.html")
    html = re.sub(r"</body>", module_tag + "\\n</body>", html, count=1, flags=re.I)

html_path.write_text(html, encoding="utf-8")
print("Native preparation passed: storage warning patched; original barcode handler exported; native bridge loaded.")
