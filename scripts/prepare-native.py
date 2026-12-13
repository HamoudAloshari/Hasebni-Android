from pathlib import Path
import base64
p=Path("www/index.html")
s=p.read_text(encoding="utf-8")
# Browser StorageManager.persist() reports an origin-level eviction policy.
# It is not a reliable indicator of Capacitor's private Android app sandbox.
cursor=0
while True:
    a=s.find('atob("',cursor)
    if a<0: break
    b=s.find('")',a+6)
    if b<0: break
    raw=s[a+6:b]
    try: decoded=base64.b64decode(raw).decode("utf-8")
    except Exception:
        cursor=b+2
        continue
    if "navigator.storage.persisted" in decoded:
        old='if (persisted !== true && !sessionStorage.getItem("hasebni_v73_persist_warned")) {'
        new='if (!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) && persisted !== true && !sessionStorage.getItem("hasebni_v73_persist_warned")) {'
        decoded=decoded.replace(old,new)
        encoded=base64.b64encode(decoded.encode("utf-8")).decode("ascii")
        s=s[:a]+'atob("'+encoded+'")'+s[b+2:]
        break
    cursor=b+2
if 'src="/native-bridge.js"' not in s:
    s=s.replace("</body>", '<script type="module" src="/native-bridge.js"></script>\\n</body>', 1)
p.write_text(s,encoding="utf-8")
