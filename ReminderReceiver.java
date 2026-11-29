package ir.masir.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;

public class ReminderReceiver extends BroadcastReceiver {
    private static final String TAG = "MasirReminderReceiver";

    @Override public void onReceive(Context context, Intent intent) {
        String title = intent == null ? "یادآوری مسیر" : intent.getStringExtra("title");
        show(context, "یادآوری مسیر", title);
    }

    static void show(Context context, String title, String body) {
        if (context == null) return;
        if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "Notification permission is not granted");
            return;
        }

        try {
            Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            PendingIntent click = null;
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                click = PendingIntent.getActivity(
                        context, 0, launch,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            }

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, "masir_reminders")
                    .setSmallIcon(android.R.drawable.ic_popup_reminder)
                    .setContentTitle(title == null || title.trim().isEmpty() ? "یادآوری مسیر" : title)
                    .setContentText(body == null || body.trim().isEmpty() ? "زمان انجام برنامه‌ات رسیده است." : body)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true);

            if (click != null) builder.setContentIntent(click);

            Notification notification = builder.build();
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify((int) (System.currentTimeMillis() & 0x7fffffff), notification);
        } catch (SecurityException | IllegalStateException error) {
            Log.e(TAG, "Notification could not be displayed", error);
        }
    }
}
