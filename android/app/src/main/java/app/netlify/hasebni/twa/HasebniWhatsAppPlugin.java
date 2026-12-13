package app.netlify.hasebni.twa;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HasebniWhatsApp")
public class HasebniWhatsAppPlugin extends Plugin {
    @PluginMethod
    public void openChat(PluginCall call) {
        String phone = call.getString("phone", "").replaceAll("[^0-9]", "");
        String message = call.getString("message", "");
        if (phone.isEmpty()) {
            call.reject("رقم واتساب غير صالح.");
            return;
        }
        Uri uri = Uri.parse("https://wa.me/" + phone + "?text=" + Uri.encode(message));
        String[] packages = {"com.whatsapp.w4b", "com.whatsapp"};
        for (String packageName : packages) {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.setPackage(packageName);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                if (intent.resolveActivity(getContext().getPackageManager()) != null) {
                    getContext().startActivity(intent);
                    call.resolve();
                    return;
                }
            } catch (ActivityNotFoundException ignored) {
                // Try the next official WhatsApp package.
            } catch (Exception error) {
                call.reject("تعذر فتح واتساب: " + error.getMessage(), error);
                return;
            }
        }
        call.reject("ثبت واتساب أو واتساب للأعمال ثم أعد المحاولة.");
    }
}