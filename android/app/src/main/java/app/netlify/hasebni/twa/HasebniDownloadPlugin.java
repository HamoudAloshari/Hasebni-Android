package app.netlify.hasebni.twa;

import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Saves a JSON backup directly into the public Downloads collection.
 * Scoped storage is used on Android 10+; no broad storage permission is needed.
 */
@CapacitorPlugin(name = "HasebniDownload")
public class HasebniDownloadPlugin extends Plugin {

    @PluginMethod
    public void saveJson(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("التنزيل المباشر إلى مجلد التنزيلات يتطلب Android 10 أو أحدث.");
            return;
        }

        String requestedName = call.getString("fileName");
        String content = call.getString("content");
        if (requestedName == null || content == null) {
            call.reject("اسم الملف أو محتواه غير موجود.");
            return;
        }

        String safeName = requestedName.replaceAll("[\\\\/:*?\"<>|]", "_")
            .replace("..", "_")
            .trim();
        if (safeName.isEmpty()) safeName = "Hasebni_Backup.json";
        if (!safeName.toLowerCase().endsWith(".json")) safeName += ".json";

        Uri insertedUri = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
            values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            insertedUri = getContext().getContentResolver().insert(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                values
            );
            if (insertedUri == null) {
                call.reject("تعذر إنشاء ملف النسخة داخل مجلد التنزيلات.");
                return;
            }

            try (OutputStream output = getContext().getContentResolver().openOutputStream(insertedUri, "w")) {
                if (output == null) throw new IllegalStateException("تعذر فتح ملف النسخة للكتابة.");
                output.write(content.getBytes(StandardCharsets.UTF_8));
                output.flush();
            }

            ContentValues ready = new ContentValues();
            ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContext().getContentResolver().update(insertedUri, ready, null, null);

            JSObject result = new JSObject();
            result.put("saved", true);
            result.put("fileName", safeName);
            result.put("uri", insertedUri.toString());
            call.resolve(result);
        } catch (Exception error) {
            if (insertedUri != null) {
                try { getContext().getContentResolver().delete(insertedUri, null, null); } catch (Exception ignored) { }
            }
            call.reject("تعذر حفظ النسخة في التنزيلات: " + error.getMessage(), error);
        }
    }
}
