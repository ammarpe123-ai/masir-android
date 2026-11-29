package ir.masir.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class BootReceiver extends BroadcastReceiver {
    private static final String TAG = "MasirBootReceiver";

    @Override public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            Log.d(TAG, "Ignoring unrelated broadcast");
            return;
        }
        try {
            ReminderScheduler.restore(context);
        } catch (RuntimeException error) {
            Log.e(TAG, "Could not restore reminders after reboot", error);
        }
    }
}
