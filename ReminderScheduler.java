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
import java.util.HashSet;
import java.util.List;
import java.util.Set;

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
        final Set<String> incomingIds = new HashSet<>();
        try {
            JSONArray input = new JSONArray(json);
            if (input.length() > 500) throw new IllegalArgumentException("Too many reminders");

            for (int i = 0; i < input.length(); i++) {
                JSONObject item = input.optJSONObject(i);
                if (item == null) throw new IllegalArgumentException("Invalid reminder at index " + i);

                String id = item.optString("id", "").trim();
                String title = item.optString("title", "یادآوری مسیر").trim();
                long when = item.optLong("when", 0L);

                if (id.isEmpty() || id.length() > 160 || when <= 0L || !incomingIds.add(id)) {
                    throw new IllegalArgumentException("Invalid or duplicate reminder fields at index " + i);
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
        JSONArray previousJson;
        final List<Reminder> previous = new ArrayList<>();
        try {
            previousJson = new JSONArray(prefs.getString("items", "[]"));
            for (int i = 0; i < previousJson.length(); i++) {
                JSONObject item = previousJson.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "").trim();
                long when = item.optLong("when", 0L);
                if (!id.isEmpty() && id.length() <= 160 && when > 0L) {
                    previous.add(new Reminder(id, item.optString("title", "یادآوری مسیر"), when));
                }
            }
        } catch (Exception error) {
            Log.e(TAG, "Stored reminder data is corrupt; refusing destructive sync", error);
            return;
        }

        long now = System.currentTimeMillis();
        JSONArray saved = new JSONArray();
        List<Reminder> future = new ArrayList<>();
        for (Reminder reminder : reminders) {
            if (reminder.when <= now) continue;
            JSONObject item = new JSONObject();
            try {
                item.put("id", reminder.id);
                item.put("title", reminder.title);
                item.put("when", reminder.when);
                saved.put(item);
                future.add(reminder);
            } catch (Exception error) {
                Log.e(TAG, "Could not serialize validated reminder; existing schedule preserved", error);
                return;
            }
        }

        // Stage the replacement alarms first. If any operation fails, restore the old set.
        for (Reminder reminder : future) {
            if (!scheduleOne(app, alarms, reminder)) {
                restorePrevious(app, alarms, previous, incomingIds);
                return;
            }
        }

        // The old legacy PendingIntent identity is no longer used. Keep the new identity
        // for IDs that remain in the replacement set; cancel removed IDs completely.
        for (Reminder old : previous) {
            cancelPendingIntent(app, alarms, old.id, false);
            if (!incomingIds.contains(old.id)) {
                cancelPendingIntent(app, alarms, old.id, true);
            }
        }

        if (!prefs.edit().putString("items", saved.toString()).commit()) {
            Log.e(TAG, "Could not persist reminder set; restoring previous alarms");
            restorePrevious(app, alarms, previous, incomingIds);
        }
    }

    private static boolean scheduleOne(Context context, AlarmManager alarms, Reminder reminder) {
        Intent intent = reminderIntent(context, reminder.id, reminder.title, true);
        PendingIntent pending = PendingIntent.getBroadcast(context, reminder.id.hashCode(), intent, FLAGS);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, reminder.when, pending);
            } else {
                alarms.set(AlarmManager.RTC_WAKEUP, reminder.when, pending);
            }
            return true;
        } catch (SecurityException | IllegalStateException error) {
            Log.e(TAG, "Could not schedule reminder " + reminder.id, error);
            return false;
        }
    }

    private static void restorePrevious(Context context, AlarmManager alarms,
                                        List<Reminder> previous, Set<String> incomingIds) {
        Set<String> previousIds = new HashSet<>();
        long now = System.currentTimeMillis();
        for (Reminder reminder : previous) {
            previousIds.add(reminder.id);
            if (reminder.when > now && !scheduleOne(context, alarms, reminder)) {
                Log.e(TAG, "Could not restore previous reminder " + reminder.id);
            }
        }
        for (String id : incomingIds) {
            if (!previousIds.contains(id)) {
                cancelPendingIntent(context, alarms, id, true);
            }
        }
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
