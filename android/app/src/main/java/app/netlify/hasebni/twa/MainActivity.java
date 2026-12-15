package app.netlify.hasebni.twa;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HasebniPdfOpenerPlugin.class);
        registerPlugin(HasebniWhatsAppPlugin.class);
        registerPlugin(HasebniGoogleAuthPlugin.class);
        registerPlugin(HasebniDownloadPlugin.class);
        super.onCreate(savedInstanceState);
    }
}