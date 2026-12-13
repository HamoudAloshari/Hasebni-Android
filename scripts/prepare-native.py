from pathlib import Path
import base64
import re

html_path = Path("www/index.html")
html = html_path.read_text(encoding="utf-8")
literal = re.compile(r'atob\("([A-Za-z0-9+/=]+)"\)')
storage_patched = False
barcode_patched = False
native_plugin_patched = False

def decode_b64(value):
    return base64.b64decode(value).decode("utf-8")

def encode_b64(value):
    return base64.b64encode(value.encode("utf-8")).decode("ascii")

def patch_match(match):
    global storage_patched, barcode_patched, native_plugin_patched
    try:
        decoded = decode_b64(match.group(1))
    except Exception:
        return match.group(0)

    changed = False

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
        old_native = "try{_np[e]=window.Capacitor&&Capacitor.registerPlugin?Capacitor.registerPlugin(e):(Capacitor.Plugins||{})[e]||null}"
        new_native = "try{_np[e]=window.__hasebniNativePlugins&&window.__hasebniNativePlugins[e]||window.Capacitor&&Capacitor.registerPlugin?window.__hasebniNativePlugins&&window.__hasebniNativePlugins[e]||Capacitor.registerPlugin(e):(Capacitor.Plugins||{})[e]||null}"
        if old_native in decoded:
            decoded = decoded.replace(old_native, new_native, 1)
            native_plugin_patched = True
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

    return 'atob("' + (encode_b64(decoded) if changed else match.group(1)) + '")'

html = literal.sub(patch_match, html)

if not storage_patched:
    raise SystemExit("Native storage warning patch was not found; refusing to build an APK with the misleading browser warning.")
if not barcode_patched:
    raise SystemExit("Original barcode result handler was not found; refusing to build with a disconnected scanner.")
if not native_plugin_patched:
    raise SystemExit("V7.5 nativePlugin resolver patch was not found; refusing to build without registered native plugin bindings.")

module_tag = '<script type="module" src="/native-bridge.js"></script>'
if module_tag not in html:
    if "</body>" not in html.lower():
        raise SystemExit("Cannot find </body> in www/index.html")
    html = re.sub(r"</body>", module_tag + "\\n</body>", html, count=1, flags=re.I)

html_path.write_text(html, encoding="utf-8")
print("Native preparation passed: storage warning patched; original barcode handler exported; native bridge loaded.")
