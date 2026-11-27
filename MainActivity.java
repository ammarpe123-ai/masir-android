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
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.webkit.WebViewAssetLoader;
import androidx.core.app.ActivityCompat;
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
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(true);
        web.addJavascriptInterface(new NativeBridge(this), "MasirNative");
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) { return !"appassets.androidplatform.net".equals(r.getUrl().getHost()); }
        });
        setContentView(web); web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }
    private void createChannel() { if (Build.VERSION.SDK_INT >= 26) { NotificationChannel c = new NotificationChannel(CHANNEL, "یادآوری‌های مسیر", NotificationManager.IMPORTANCE_HIGH); c.setDescription("یادآوری کارهای برنامه روزانه"); getSystemService(NotificationManager.class).createNotificationChannel(c); } }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    public static class NativeBridge {
        private final Context c; NativeBridge(Context c) { this.c = c; }
        @JavascriptInterface public void syncReminders(String json) { ReminderScheduler.sync(c, json); }
        @JavascriptInterface public void testNotification() { ReminderReceiver.show(c, "مسیر", "اعلان آزمایشی؛ برنامه آماده یادآوری است."); }
    }
}
