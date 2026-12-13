package app.netlify.hasebni.twa;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Keep Android's normal system-bar insets. Edge-to-edge drew the WebView
        // behind the status/navigation bars and obscured the first/last controls.
    }
}
