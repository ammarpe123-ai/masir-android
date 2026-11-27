package ir.masir.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.os.Build;
import androidx.core.app.NotificationCompat;

public class ReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { show(c,"یادآوری مسیر",i.getStringExtra("title")); }
    static void show(Context c,String title,String body) {
        Intent launch=c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        PendingIntent pi=PendingIntent.getActivity(c,0,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification n=new NotificationCompat.Builder(c,"masir_reminders").setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle(title).setContentText(body==null?"زمان انجام برنامه‌ات رسیده است.":body).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pi).build();
        ((NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE)).notify((int)(System.currentTimeMillis()%Integer.MAX_VALUE),n);
    }
}
