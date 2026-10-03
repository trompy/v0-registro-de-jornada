package com.example.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;

@CapacitorPlugin(name = "LocationServicePlugin")
public class LocationServicePlugin extends Plugin {

    @PluginMethod
    public void startService(PluginCall call) {
        Context context = getContext();
        Intent serviceIntent = new Intent(context, LocationService.class);
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent);
        } else {
            context.startService(serviceIntent);
        }
        
        call.resolve();
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Context context = getContext();
        Intent serviceIntent = new Intent(context, LocationService.class);
        context.stopService(serviceIntent);
        
        call.resolve();
    }

    @PluginMethod
    
    public void saveEffectiveSchedule(PluginCall call) {
        try {
            String weekStart = call.getString("weekStart", "");
            String payload = call.getString("payload", "");
            Context ctx = bridge.getContext();
            SharedPreferences prefs = ctx.getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
            prefs.edit()
                    .putString("effectiveScheduleWeekStart", weekStart)
                    .putString("effectiveScheduleWeek", payload)
                    .apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("Error guardando horario efectivo", e);
        }
    }
    @PluginMethod
    public void configureService(PluginCall call) {
        String userId = call.getString("userId");
        String companyId = call.getString("companyId");
        String supabaseUrl = call.getString("supabaseUrl");
        String supabaseKey = call.getString("supabaseKey");
        
        if (userId == null || companyId == null || supabaseUrl == null || supabaseKey == null) {
            call.reject("Missing required configuration parameters");
            return;
        }
        
        SharedPreferences prefs = getContext().getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        
        editor.putString("userId", userId);
        editor.putString("companyId", companyId);
        editor.putString("supabaseUrl", supabaseUrl);
        editor.putString("supabaseKey", supabaseKey);
        editor.apply();
        
        call.resolve();
    }

    @PluginMethod
    public void setWorkCenter(PluginCall call) {
        Double latitude = call.getDouble("latitude");
        Double longitude = call.getDouble("longitude");
        Float radius = call.getFloat("radius", 100f);
        
        if (latitude == null || longitude == null) {
            call.reject("Latitude and longitude are required");
            return;
        }
        
        SharedPreferences prefs = getContext().getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        
        editor.putLong("workCenterLat", Double.doubleToRawLongBits(latitude));
        editor.putLong("workCenterLon", Double.doubleToRawLongBits(longitude));
        editor.putFloat("workCenterRadius", radius);
        editor.putBoolean("autoClockEnabled", true);
        editor.apply();
        
        call.resolve();
    }

    @PluginMethod
    public void setAutoClockEnabled(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled", false);
        
        SharedPreferences prefs = getContext().getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        editor.putBoolean("autoClockEnabled", enabled);
        editor.apply();
        
        call.resolve();
    }

    @PluginMethod
    public void getLocation(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences("LocationData", Context.MODE_PRIVATE);
        
        long latBits = prefs.getLong("latitude", 0);
        long lonBits = prefs.getLong("longitude", 0);
        float accuracy = prefs.getFloat("accuracy", 0);
        long timestamp = prefs.getLong("timestamp", 0);
        
        if (latBits == 0 && lonBits == 0) {
            call.reject("No location available");
            return;
        }
        
        double latitude = Double.longBitsToDouble(latBits);
        double longitude = Double.longBitsToDouble(lonBits);
        
        JSObject result = new JSObject();
        result.put("latitude", latitude);
        result.put("longitude", longitude);
        result.put("accuracy", accuracy);
        result.put("timestamp", timestamp);
        
        call.resolve(result);
    }

    @PluginMethod
    public void isAtWorkCenter(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences("AutoClockSettings", Context.MODE_PRIVATE);
        boolean isAtWork = prefs.getBoolean("isAtWorkCenter", false);
        
        JSObject result = new JSObject();
        result.put("isAtWorkCenter", isAtWork);
        call.resolve(result);
    }
}
