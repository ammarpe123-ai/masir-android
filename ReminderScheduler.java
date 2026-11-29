package ir.masir.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public final class ReminderScheduler {
    private static final String TAG = "MasirReminders";
    private static final String PREF = "masir_native_reminders";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    private ReminderScheduler() {}

    static synchronized void sync(Context context, String json) {
        if (context == null || json == null || json.length() > 200_000) {
            Log.w(TAG, "Rejected empty or oversized reminder payload");
            return;
        }

        final List<Reminder> reminders = new ArrayList<>();
        try {
            JSONArray input = new JSONArray(json);
            if (input.length() > 500) throw new IllegalArgumentException("Too many reminders");

            for (int i = 0; i < input.length(); i++) {
                JSONObject item = input.optJSONObject(i);
                if (item == null) throw new IllegalArgumentException("Invalid reminder at index " + i);

                String id = item.optString("id", "").trim();
                String title = item.optString("title", "یادآوری مسیر").trim();
                long when = item.optLong("when", 0L);

                if (id.isEmpty() || id.length() > 160 || when <= 0L) {
                    throw new IllegalArgumentException("Invalid reminder fields at index " + i);
                }
                reminders.add(new Reminder(id, title.isEmpty() ? "یادآوری مسیر" : title, when));
            }
        } catch (Exception error) {
            Log.e(TAG, "Reminder payload rejected; existing schedule preserved", error);
            return;
        }

        Context app = context.getApplicationContext();
        AlarmManager alarms = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) {
            Log.e(TAG, "AlarmManager unavailable; existing schedule preserved");
            return;
        }

        android.content.SharedPreferences prefs = app.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        JSONArray previous;
        try {
            previous = new JSONArray(prefs.getString("items", "[]"));
        } catch (Exception error) {
            Log.e(TAG, "Stored reminder data is corrupt; refusing destructive sync", error);
            return;
        }

        // Cancel both the original v1.3 PendingIntent identity and the collision-safe identity.
        for (int i = 0; i < previous.length(); i++) {
            JSONObject old = previous.optJSONObject(i);
            if (old == null) continue;
            String id = old.optString("id", "");
            if (id.isEmpty()) continue;
            cancelPendingIntent(app, alarms, id, false);
            cancelPendingIntent(app, alarms, id, true);
        }

        JSONArray saved = new JSONArray();
        long now = System.currentTimeMillis();
        for (Reminder reminder : reminders) {
            JSONObject item = new JSONObject();
            try {
                item.put("id", reminder.id);
                item.put("title", reminder.title);
                item.put("when", reminder.when);
                saved.put(item);
            } catch (Exception error) {
                Log.e(TAG, "Could not serialize validated reminder", error);
                return;
            }

            if (reminder.when <= now) continue;
            Intent intent = reminderIntent(app, reminder.id, reminder.title, true);
            PendingIntent pending = PendingIntent.getBroadcast(app, reminder.id.hashCode(), intent, FLAGS);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, reminder.when, pending);
                } else {
                    alarms.set(AlarmManager.RTC_WAKEUP, reminder.when, pending);
                }
            } catch (SecurityException | IllegalStateException error) {
                Log.e(TAG, "Could not schedule reminder " + reminder.id, error);
            }
        }

        prefs.edit().putString("items", saved.toString()).apply();
    }

    private static void cancelPendingIntent(Context context, AlarmManager alarms, String id, boolean uniqueData) {
        Intent intent = reminderIntent(context, id, "", uniqueData);
        PendingIntent pending = PendingIntent.getBroadcast(
                context, id.hashCode(), intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pending != null) {
            alarms.cancel(pending);
            pending.cancel();
        }
    }

    private static Intent reminderIntent(Context context, String id, String title, boolean uniqueData) {
        Intent intent = new Intent(context, ReminderReceiver.class).putExtra("id", id).putExtra("title", title);
        if (uniqueData) intent.setData(Uri.parse("masir://reminder/" + Uri.encode(id)));
        return intent;
    }

    static void restore(Context context) {
        if (context == null) return;
        String json = context.getApplicationContext()
                .getSharedPreferences(PREF, Context.MODE_PRIVATE)
                .getString("items", "[]");
        sync(context, json);
    }

    private static final class Reminder {
        final String id;
        final String title;
        final long when;
        Reminder(String id, String title, long when) {
            this.id = id;
            this.title = title.length() > 120 ? title.substring(0, 120) : title;
            this.when = when;
        }
    }
}
