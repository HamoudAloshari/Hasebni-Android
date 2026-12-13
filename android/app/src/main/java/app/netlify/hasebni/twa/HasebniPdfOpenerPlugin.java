package app.netlify.hasebni.twa;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.IOException;

@CapacitorPlugin(name = "HasebniPdfOpener")
public class HasebniPdfOpenerPlugin extends Plugin {
    @PluginMethod
    public void openPdf(PluginCall call) {
        String name = call.getString("path");
        if (name == null || name.trim().isEmpty() || name.contains("/") ||
            name.contains("\\\\") || name.contains("..")) {
            call.reject("اسم ملف PDF غير صالح.");
            return;
        }

        final File pdf;
        final Uri uri;
        try {
            File cacheRoot = getContext().getCacheDir().getCanonicalFile();
            pdf = new File(cacheRoot, name).getCanonicalFile();
            if (!pdf.getPath().startsWith(cacheRoot.getPath() + File.separator)) {
                call.reject("مسار ملف PDF غير مسموح.");
                return;
            }
            if (!pdf.isFile() || pdf.length() <= 0) {
                call.reject("ملف PDF غير موجود أو فارغ.");
                return;
            }
            uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                pdf
            );
        } catch (IOException | IllegalArgumentException error) {
            call.reject("تعذر تجهيز ملف PDF للفتح: " + error.getMessage(), error);
            return;
        }

        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/pdf");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_ACTIVITY_NO_HISTORY);
        intent.setClipData(ClipData.newUri(getContext().getContentResolver(), "PDF", uri));

        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(intent);
                JSObject result = new JSObject();
                result.put("opened", true);
                call.resolve(result);
            } catch (ActivityNotFoundException error) {
                call.reject("لا يوجد تطبيق مثبت لفتح ملفات PDF على هذا الجهاز.", error);
            } catch (Exception error) {
                call.reject("تعذر فتح ملف PDF: " + error.getMessage(), error);
            }
        });
    }
}