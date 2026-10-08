package com.example.app;

import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

public class WatchdogReceiver extends BroadcastReceiver {

    private static final String TAG = "LocationService";
    public static final String ACTION_WATCHDOG = "com.example.app.ACTION_WATCHDOG";
    private static final long INTERVAL_MS = 15L * 60L * 1000L;
    private static final int REQUEST_CODE = 1001;

    /** Programa la siguiente comprobacion (cadena de alarmas cada 15 min). */
    public static void scheduleNext(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(context, WatchdogReceiver.class);
        i.setAction(ACTION_WATCHDOG);
        PendingIntent pi = PendingIntent.getBroadcast(context, REQUEST_CODE, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long triggerAt = System.currentTimeMillis() + INTERVAL_MS;
        boolean canExact = true;
        if (Build.VERSION.SDK_INT >= 31) {
            canExact = am.canScheduleExactAlarms();
        }
        try {
            if (Build.VERSION.SDK_INT >= 23 && canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else if (Build.VERSION.SDK_INT >= 23) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
            Log.d(TAG, "Watchdog: proxima comprobacion en 15 min (exact=" + canExact + ")");
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= 23) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
            Log.d(TAG, "Watchdog: sin alarma exacta, programado inexacto");
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = context.getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
        boolean enabled = prefs.getBoolean("autoClockEnabled", false);
        String userId = prefs.getString("userId", "");
        if (!enabled || userId.isEmpty()) {
            Log.d(TAG, "Watchdog: autoClock apagado, no reactiva");
            return;
        }
        if (isServiceRunning(context)) {
            Log.d(TAG, "Watchdog: servicio vivo, nada que hacer");
        } else {
            Log.d(TAG, "Watchdog: servicio muerto, reactivando...");
            try {
                Intent svc = new Intent(context, LocationService.class);
                if (Build.VERSION.SDK_INT >= 26) {
                    context.startForegroundService(svc);
                } else {
                    context.startService(svc);
                }
            } catch (Exception e) {
                Log.e(TAG, "Watchdog: no se pudo arrancar el servicio", e);
            }
        }
        scheduleNext(context);
    }

    private boolean isServiceRunning(Context context) {
        ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        if (am == null) return false;
        for (ActivityManager.RunningServiceInfo s : am.getRunningServices(Integer.MAX_VALUE)) {
            if (LocationService.class.getName().equals(s.service.getClassName())) return true;
        }
        return false;
    }
}