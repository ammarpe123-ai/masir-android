package ir.masir.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.core.app.ActivityCompat;
import java.util.Collections;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private static final String CHANNEL = "masir_reminders";
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(0xFF0D0D14);
        getWindow().setNavigationBarColor(0xFF0D0D14);
        createChannel();
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 41);
        WebView.setWebContentsDebuggingEnabled(false);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web = new WebView(this);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setAllowFileAccessFromFileURLs(false); s.setAllowUniversalAccessFromFileURLs(false); s.setJavaScriptCanOpenWindowsAutomatically(false); s.setSupportMultipleWindows(false); s.setGeolocationEnabled(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Set<String> allowedOrigins = Collections.singleton("https://appassets.androidplatform.net");
            WebViewCompat.addWebMessageListener(web, "MasirNative", allowedOrigins,
                    (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                        if (!isMainFrame || sourceOrigin == null
                                || !"https".equals(sourceOrigin.getScheme())
                                || !"appassets.androidplatform.net".equals(sourceOrigin.getHost())
                                || sourceOrigin.getPort() != -1) return;
                        handleNativeMessage(this, message == null ? null : message.getData());
                    });
        }
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) { android.net.Uri u = r.getUrl(); boolean internal = "https".equals(u.getScheme()) && "appassets.androidplatform.net".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/assets/"); return !internal; }
        });
        setContentView(web); web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }
    private void createChannel() { if (Build.VERSION.SDK_INT >= 26) { NotificationChannel c = new NotificationChannel(CHANNEL, "یادآوری‌های مسیر", NotificationManager.IMPORTANCE_HIGH); c.setDescription("یادآوری کارهای برنامه روزانه"); getSystemService(NotificationManager.class).createNotificationChannel(c); } }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    private static void handleNativeMessage(Context context, String data) {
        if (context == null || data == null || data.length() > 250_000) return;
        try {
            JSONObject message = new JSONObject(data);
            String action = message.optString("action", "");
            if ("testNotification".equals(action)) {
                ReminderReceiver.show(context, "مسیر", "اعلان آزمایشی؛ برنامه آماده یادآوری است.");
            } else if ("syncReminders".equals(action)) {
                Object payload = message.opt("payload");
                if (payload instanceof JSONArray) ReminderScheduler.sync(context, payload.toString());
            }
        } catch (Exception error) {
            android.util.Log.w("MasirBridge", "Rejected invalid web message", error);
        }
    }
}
