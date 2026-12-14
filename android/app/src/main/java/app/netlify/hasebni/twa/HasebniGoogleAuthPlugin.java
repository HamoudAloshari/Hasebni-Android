package app.netlify.hasebni.twa;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Task;

@CapacitorPlugin(name = "HasebniGoogleAuth")
public class HasebniGoogleAuthPlugin extends Plugin {
    private static final String DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
    private static final String DRIVE_APPDATA = "https://www.googleapis.com/auth/drive.appdata";

    @PluginMethod
    public void signIn(PluginCall call) {
        String webClientId = BuildConfig.HASEBNI_GOOGLE_WEB_CLIENT_ID;
        if (webClientId == null || webClientId.trim().isEmpty()) {
            call.reject("Google OAuth is not configured: set HASEBNI_GOOGLE_WEB_CLIENT_ID to the Web OAuth client ID.");
            return;
        }

        GoogleSignInOptions options = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestIdToken(webClientId)
            .requestServerAuthCode(webClientId, true)
            .requestScopes(new Scope(DRIVE_FILE), new Scope(DRIVE_APPDATA))
            .build();

        Intent intent = GoogleSignIn.getClient(getContext(), options).getSignInIntent();
        startActivityForResult(call, intent, "handleGoogleSignInResult");
    }

    @ActivityCallback
    private void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            call.reject("Google sign-in was cancelled or did not return a result.");
            return;
        }
        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(result.getData());
        try {
            GoogleSignInAccount account = task.getResult(com.google.android.gms.common.api.ApiException.class);
            JSObject data = new JSObject();
            data.put("idToken", account.getIdToken());
            data.put("serverAuthCode", account.getServerAuthCode());
            data.put("email", account.getEmail());
            data.put("displayName", account.getDisplayName());
            data.put("photoUrl", account.getPhotoUrl() == null ? null : account.getPhotoUrl().toString());
            call.resolve(data);
        } catch (Exception error) {
            call.reject("Google sign-in failed: " + error.getMessage(), error);
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        GoogleSignIn.getClient(getContext(), GoogleSignInOptions.DEFAULT_SIGN_IN)
            .signOut()
            .addOnCompleteListener(task -> {
                if (task.isSuccessful()) call.resolve();
                else call.reject("Could not sign out from Google.", task.getException());
            });
    }
}