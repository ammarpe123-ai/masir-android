package ir.masir.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public final class ReminderScheduler {
    private static final String PREF="masir_native_reminders";
    static void sync(Context c, String json) {
        try {
            JSONArray arr = new JSONArray(json);
            android.content.SharedPreferences prefs=c.getSharedPreferences(PREF,0);
            JSONArray old=new JSONArray(prefs.getString("items","[]"));
            AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
            for(int k=0;k<old.length();k++){JSONObject prev=old.optJSONObject(k);if(prev==null)continue;String oldId=prev.optString("id");Intent oldIn=new Intent(c,ReminderReceiver.class).putExtra("id",oldId);PendingIntent oldPi=PendingIntent.getBroadcast(c,oldId.hashCode(),oldIn,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);if(oldPi!=null){am.cancel(oldPi);oldPi.cancel();}}
            prefs.edit().putString("items",arr.toString()).apply();
            for(int i=0;i<arr.length();i++) {
                JSONObject o=arr.getJSONObject(i); String id=o.optString("id"); long when=o.optLong("when",0); String title=o.optString("title","یادآوری مسیر");
                if(id.isEmpty()||when<=System.currentTimeMillis()) continue;
                Intent in=new Intent(c,ReminderReceiver.class).putExtra("id",id).putExtra("title",title);
                PendingIntent pi=PendingIntent.getBroadcast(c,id.hashCode(),in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                if(Build.VERSION.SDK_INT>=23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi); else am.set(AlarmManager.RTC_WAKEUP,when,pi);
            }
        } catch(Exception ignored) { }
    }
    static void restore(Context c) { String j=c.getSharedPreferences(PREF,0).getString("items","[]"); sync(c,j); }
}
