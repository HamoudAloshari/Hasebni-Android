package app.netlify.hasebni.twa;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 15+ enforces edge-to-edge for modern target SDKs.
        // Capacitor 9 SystemBars handles WebView safe-area insets.
        EdgeToEdge.enable(this);
    }
}
