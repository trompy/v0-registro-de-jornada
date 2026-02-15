package com.example.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class LocationService extends Service implements LocationListener {
    private static final String TAG = "LocationService";
    private static final String CHANNEL_ID = "LocationServiceChannel";
    private static final String ALERT_CHANNEL_ID = "LocationAlertsChannel";
    private static final int NOTIFICATION_ID = 1;
    
    private static final long MIN_TIME_BETWEEN_UPDATES = 30000; // 30 segundos
    private static final float MIN_DISTANCE_CHANGE = 10; // 10 metros
    private static final long REMINDER_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutos
    
    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private Location lastKnownLocation;
    private NotificationManager notificationManager;
    private Vibrator vibrator;
    
    private Handler autoClockHandler;
    private Runnable autoClockRunnable;
    private boolean isProcessingClockAction = false;
    private String lastClockAction = "";
    private long lastClockActionTime = 0;
    private String lastReminderAction = "";
    private long lastReminderTime = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        Log.d(TAG, "LocationService onCreate");
        
        createNotificationChannel();
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        
        // Adquirir WakeLock para mantener el servicio activo
        PowerManager powerManager = (PowerManager) getSystemService(POWER_SERVICE);
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LocationService::WakeLock");
        wakeLock.acquire();
        
        // Inicializar LocationManager
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        startLocationUpdates();
        
        startAutoClockChecker();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Log.d(TAG, "LocationService onStartCommand");
        
        // Crear notificación persistente
        Notification notification = createNotification("Iniciando rastreo...", "Esperando ubicación GPS");
        startForeground(NOTIFICATION_ID, notification);
        
        return START_STICKY; // Reiniciar el servicio si es terminado por el sistema
    }

    private void startLocationUpdates() {
        try {
            // Solicitar actualizaciones de ubicación de GPS
            if (locationManager != null) {
                locationManager.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    MIN_TIME_BETWEEN_UPDATES,
                    MIN_DISTANCE_CHANGE,
                    this
                );
                
                // También usar NETWORK_PROVIDER como respaldo
                locationManager.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    MIN_TIME_BETWEEN_UPDATES,
                    MIN_DISTANCE_CHANGE,
                    this
                );
                
                Log.d(TAG, "Location updates started");
                
                // Obtener última ubicación conocida
                Location lastGpsLocation = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                Location lastNetworkLocation = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                
                if (lastGpsLocation != null) {
                    onLocationChanged(lastGpsLocation);
                } else if (lastNetworkLocation != null) {
                    onLocationChanged(lastNetworkLocation);
                }
            }
        } catch (SecurityException e) {
            Log.e(TAG, "No hay permisos de ubicación", e);
            updateNotification("Error", "Sin permisos de ubicación");
        }
    }

    @Override
    public void onLocationChanged(Location location) {
        lastKnownLocation = location;
        
        double latitude = location.getLatitude();
        double longitude = location.getLongitude();
        float accuracy = location.getAccuracy();
        
        Log.d(TAG, String.format("Nueva ubicación: lat=%.6f, lon=%.6f, accuracy=%.1fm", 
            latitude, longitude, accuracy));
        
        // Actualizar notificación con la ubicación actual
        String locationText = String.format("Lat: %.4f, Lon: %.4f (±%.0fm)", 
            latitude, longitude, accuracy);
        updateNotification("Rastreando ubicación", locationText);
        
        // Guardar ubicación en SharedPreferences para que JavaScript pueda acceder
        saveLocationToPreferences(latitude, longitude, accuracy);
        
        checkAutoClockInOut(latitude, longitude);
    }

    private void checkAutoClockInOut(double latitude, double longitude) {
        // Evitar procesamiento concurrente
        if (isProcessingClockAction) {
            Log.d(TAG, "Ya hay una acción de fichaje en proceso, saltando verificación");
            return;
        }
        
        // Obtener configuración de SharedPreferences
        SharedPreferences prefs = getSharedPreferences("AutoClockSettings", MODE_PRIVATE);
        String userId = prefs.getString("userId", "");
        String companyId = prefs.getString("companyId", "");
        String supabaseUrl = prefs.getString("supabaseUrl", "");
        String supabaseKey = prefs.getString("supabaseKey", "");
        
        if (userId.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            Log.d(TAG, "Configuración incompleta para fichaje automático");
            return;
        }
        
        boolean autoClockEnabled = prefs.getBoolean("autoClockEnabled", false);

        // Ejecutar en un hilo separado para no bloquear el hilo principal
        new Thread(() -> {
            try {
                isProcessingClockAction = true;
                
                // 1. Obtener centros de trabajo activos
                JSONArray workCenters = fetchWorkCenters(supabaseUrl, supabaseKey, companyId);
                if (workCenters == null || workCenters.length() == 0) {
                    Log.d(TAG, "No hay centros de trabajo disponibles");
                    return;
                }
                
                // 2. Buscar centro más cercano dentro del rango
                JSONObject nearestCenter = findNearestWorkCenter(workCenters, latitude, longitude);
                
                // 3. Verificar si hay un registro activo (sin clock_out)
                JSONObject activeRecord = fetchActiveTimeRecord(supabaseUrl, supabaseKey, userId);
                
                if (autoClockEnabled) {
                    // 4. Decidir acción: fichar entrada, fichar salida, o nada
                    if (activeRecord != null) {
                        // Ya está fichado, verificar si debe fichar salida
                        handleClockOut(activeRecord, nearestCenter, latitude, longitude, supabaseUrl, supabaseKey);
                    } else if (nearestCenter != null) {
                        // No está fichado, verificar si debe fichar entrada
                        handleClockIn(nearestCenter, latitude, longitude, userId, companyId, supabaseUrl, supabaseKey);
                    }
                } else {
                    // Auto-fichaje desactivado: enviar recordatorios si corresponde
                    handleClockReminders(activeRecord, nearestCenter, userId, companyId, supabaseUrl, supabaseKey);
                }
                
            } catch (Exception e) {
                Log.e(TAG, "Error en checkAutoClockInOut", e);
            } finally {
                isProcessingClockAction = false;
            }
        }).start();
    }

    private JSONObject findNearestWorkCenter(JSONArray workCenters, double userLat, double userLon) {
        try {
            JSONObject nearestCenter = null;
            float minDistance = Float.MAX_VALUE;
            
            for (int i = 0; i < workCenters.length(); i++) {
                JSONObject center = workCenters.getJSONObject(i);
                double centerLat = center.getDouble("latitude");
                double centerLon = center.getDouble("longitude");
                int maxDistance = center.getInt("max_distance_meters");
                
                float[] results = new float[1];
                Location.distanceBetween(userLat, userLon, centerLat, centerLon, results);
                float distance = results[0];
                
                Log.d(TAG, String.format("Distancia a %s: %.0fm (máx: %dm)", 
                    center.getString("name"), distance, maxDistance));
                
                if (distance <= maxDistance && distance < minDistance) {
                    minDistance = distance;
                    nearestCenter = center;
                }
            }
            
            if (nearestCenter != null) {
                Log.d(TAG, "Centro más cercano: " + nearestCenter.getString("name") + " a " + Math.round(minDistance) + "m");
            }
            
            return nearestCenter;
        } catch (Exception e) {
            Log.e(TAG, "Error al buscar centro más cercano", e);
            return null;
        }
    }

    private void handleClockIn(JSONObject workCenter, double lat, double lon, String userId, String companyId, String supabaseUrl, String supabaseKey) {
        try {
            String centerName = workCenter.getString("name");
            String centerId = workCenter.getString("id");
            
            // Verificar día laborable
            if (!isWorkingDay(workCenter)) {
                Log.d(TAG, "No es día laborable en " + centerName);
                return;
            }
            
            // Verificar horario
            if (!isWithinSchedule(workCenter)) {
                Log.d(TAG, "Fuera de horario en " + centerName);
                return;
            }
            
            // Evitar fichar múltiples veces en poco tiempo
            if (lastClockAction.equals("clock_in_" + centerId) && 
                (System.currentTimeMillis() - lastClockActionTime) < 300000) { // 5 minutos
                Log.d(TAG, "Ya se fichó entrada recientemente en " + centerName);
                return;
            }
            
            // Crear registro de entrada
            boolean success = createClockInRecord(userId, companyId, centerId, lat, lon, workCenter, supabaseUrl, supabaseKey);
            
            if (success) {
                lastClockAction = "clock_in_" + centerId;
                lastClockActionTime = System.currentTimeMillis();
                
                showClockNotification("✅ Fichaje de Entrada Automático", 
                    "Has fichado entrada en " + centerName, true);
                Log.d(TAG, "✅ Fichaje de entrada exitoso en " + centerName);
            }
            
        } catch (Exception e) {
            Log.e(TAG, "Error al manejar fichaje de entrada", e);
        }
    }

    private void handleClockOut(JSONObject activeRecord, JSONObject nearestCenter, double lat, double lon, String supabaseUrl, String supabaseKey) {
        try {
            String recordId = activeRecord.getString("id");
            String workCenterId = activeRecord.getString("work_center_id");
            
            // Verificar si debe fichar salida por alejarse del centro
            if (nearestCenter == null || !nearestCenter.getString("id").equals(workCenterId)) {
                Log.d(TAG, "Usuario alejado del centro, fichando salida automática");
                updateClockOutRecord(recordId, lat, lon, supabaseUrl, supabaseKey);
                return;
            }
            
            // Verificar si debe fichar salida por fin de turno
            if (shouldClockOutByTime(activeRecord, nearestCenter)) {
                Log.d(TAG, "Fin de turno alcanzado, fichando salida automática");
                updateClockOutRecord(recordId, lat, lon, supabaseUrl, supabaseKey);
            }
            
        } catch (Exception e) {
            Log.e(TAG, "Error al manejar fichaje de salida", e);
        }
    }

    private boolean isWorkingDay(JSONObject workCenter) {
        try {
            JSONArray workingDays = workCenter.getJSONArray("working_days");
            Calendar calendar = Calendar.getInstance();
            String[] dayNames = {"sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"};
            String currentDay = dayNames[calendar.get(Calendar.DAY_OF_WEEK) - 1];
            
            for (int i = 0; i < workingDays.length(); i++) {
                if (workingDays.getString(i).equalsIgnoreCase(currentDay)) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            Log.e(TAG, "Error al verificar día laborable", e);
            return false;
        }
    }

    private boolean isWithinSchedule(JSONObject workCenter) {
        try {
            SimpleDateFormat timeFormat = new SimpleDateFormat("HH:mm", Locale.getDefault());
            String currentTime = timeFormat.format(new Date());
            
            String shiftType = workCenter.getString("shift_type");
            String morningStart = workCenter.getString("morning_start");
            String morningEnd = workCenter.getString("morning_end");
            
            if (shiftType.equals("single")) {
                return currentTime.compareTo(morningStart) >= 0 && currentTime.compareTo(morningEnd) <= 0;
            } else {
                boolean inMorning = currentTime.compareTo(morningStart) >= 0 && currentTime.compareTo(morningEnd) <= 0;
                
                if (workCenter.has("afternoon_start") && !workCenter.isNull("afternoon_start")) {
                    String afternoonStart = workCenter.getString("afternoon_start");
                    String afternoonEnd = workCenter.getString("afternoon_end");
                    boolean inAfternoon = currentTime.compareTo(afternoonStart) >= 0 && currentTime.compareTo(afternoonEnd) <= 0;
                    return inMorning || inAfternoon;
                }
                
                return inMorning;
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al verificar horario", e);
            return false;
        }
    }

    private boolean isWithinAfternoonSchedule(JSONObject workCenter) {
        try {
            if (!workCenter.has("afternoon_start") || workCenter.isNull("afternoon_start")) {
                return false;
            }
            SimpleDateFormat timeFormat = new SimpleDateFormat("HH:mm", Locale.getDefault());
            String currentTime = timeFormat.format(new Date());
            String afternoonStart = workCenter.getString("afternoon_start");
            String afternoonEnd = workCenter.getString("afternoon_end");
            return currentTime.compareTo(afternoonStart) >= 0 && currentTime.compareTo(afternoonEnd) <= 0;
        } catch (Exception e) {
            Log.e(TAG, "Error al verificar horario de tarde", e);
            return false;
        }
    }

    private boolean shouldSendReminder(String key) {
        long now = System.currentTimeMillis();
        if (key.equals(lastReminderAction) && (now - lastReminderTime) < REMINDER_COOLDOWN_MS) {
            return false;
        }
        lastReminderAction = key;
        lastReminderTime = now;
        return true;
    }

    private void handleClockReminders(JSONObject activeRecord, JSONObject nearestCenter, String userId, String companyId, String supabaseUrl, String supabaseKey) {
        try {
            if (nearestCenter == null) {
                return;
            }

            String centerName = nearestCenter.getString("name");
            String centerId = nearestCenter.getString("id");

            if (!isWorkingDay(nearestCenter) || !isWithinSchedule(nearestCenter)) {
                return;
            }

            if (activeRecord != null) {
                String workCenterId = activeRecord.getString("work_center_id");
                if (!centerId.equals(workCenterId)) {
                    return;
                }
                if (shouldClockOutByTime(activeRecord, nearestCenter)) {
                    String reminderKey = "clock_out_" + activeRecord.getString("id");
                    if (shouldSendReminder(reminderKey)) {
                        showClockNotification("⏰ Hora de salida", "Es la hora de salida en " + centerName + ". No olvides fichar.", true);
                    }
                }
                return;
            }

            JSONObject latestRecord = fetchLatestTimeRecordToday(supabaseUrl, supabaseKey, userId, companyId);
            if (latestRecord == null) {
                String reminderKey = "clock_in_" + centerId;
                if (shouldSendReminder(reminderKey)) {
                    showClockNotification("⏰ Recordatorio de fichaje", "Estás en " + centerName + " y aún no has fichado entrada.", true);
                }
                return;
            }

            boolean hasAfternoonClockIn = !latestRecord.isNull("afternoon_clock_in_time");
            if (!hasAfternoonClockIn && isWithinAfternoonSchedule(nearestCenter)) {
                String reminderKey = "clock_in_afternoon_" + centerId;
                if (shouldSendReminder(reminderKey)) {
                    showClockNotification("⏰ Recordatorio de fichaje", "Estás en " + centerName + " y aún no has fichado la entrada de tarde.", true);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al manejar recordatorios de fichaje", e);
        }
    }

    private boolean shouldClockOutByTime(JSONObject activeRecord, JSONObject workCenter) {
        try {
            SimpleDateFormat timeFormat = new SimpleDateFormat("HH:mm", Locale.getDefault());
            String currentTime = timeFormat.format(new Date());
            
            String shiftType = workCenter.getString("shift_type");
            
            if (shiftType.equals("single")) {
                String morningEnd = workCenter.getString("morning_end");
                return currentTime.compareTo(morningEnd) >= 0;
            } else {
                if (workCenter.has("afternoon_end") && !workCenter.isNull("afternoon_end")) {
                    String afternoonEnd = workCenter.getString("afternoon_end");
                    return currentTime.compareTo(afternoonEnd) >= 0;
                } else {
                    String morningEnd = workCenter.getString("morning_end");
                    return currentTime.compareTo(morningEnd) >= 0;
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al verificar fin de turno", e);
            return false;
        }
    }

    private JSONArray fetchWorkCenters(String supabaseUrl, String supabaseKey, String companyId) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/work_centers?company_id=eq." + companyId + "&is_active=eq.true&select=*");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) {
                    response.append(line);
                }
                in.close();
                return new JSONArray(response.toString());
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener centros de trabajo", e);
        }
        return null;
    }

    private JSONObject fetchActiveTimeRecord(String supabaseUrl, String supabaseKey, String userId) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/time_records?user_id=eq." + userId + "&clock_out_time=is.null&select=*");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) {
                    response.append(line);
                }
                in.close();
                
                JSONArray records = new JSONArray(response.toString());
                if (records.length() > 0) {
                    return records.getJSONObject(0);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener registro activo", e);
        }
        return null;
    }

    private JSONObject fetchLatestTimeRecordToday(String supabaseUrl, String supabaseKey, String userId, String companyId) {
        try {
            SimpleDateFormat dateFormat = new SimpleDateFormat("yyyy-MM-dd", Locale.getDefault());
            String today = dateFormat.format(new Date());
            String start = today + "T00:00:00";
            String end = today + "T23:59:59";

            URL url = new URL(
                supabaseUrl + "/rest/v1/time_records?user_id=eq." + userId +
                "&company_id=eq." + companyId +
                "&clock_in_time=gte." + start +
                "&clock_in_time=lte." + end +
                "&order=clock_in_time.desc&limit=1&select=*"
            );
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);

            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) {
                    response.append(line);
                }
                in.close();

                JSONArray records = new JSONArray(response.toString());
                if (records.length() > 0) {
                    return records.getJSONObject(0);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener último registro del día", e);
        }
        return null;
    }

    private boolean createClockInRecord(String userId, String companyId, String workCenterId, double lat, double lon, JSONObject workCenter, String supabaseUrl, String supabaseKey) {
        try {
            SimpleDateFormat isoFormat = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.getDefault());
            isoFormat.setTimeZone(TimeZone.getTimeZone("UTC"));
            String clockInTime = isoFormat.format(new Date());
            
            // Determinar turno
            Calendar calendar = Calendar.getInstance();
            int hour = calendar.get(Calendar.HOUR_OF_DAY);
            boolean isMorningShift = hour < 14;
            
            String shiftType = workCenter.getString("shift_type");
            String scheduledStart, scheduledEnd, shift;
            
            if (shiftType.equals("single")) {
                scheduledStart = workCenter.getString("morning_start");
                scheduledEnd = workCenter.getString("morning_end");
                shift = "morning";
            } else {
                if (isMorningShift) {
                    scheduledStart = workCenter.getString("morning_start");
                    scheduledEnd = workCenter.getString("morning_end");
                    shift = "morning";
                } else {
                    scheduledStart = workCenter.optString("afternoon_start", workCenter.getString("morning_start"));
                    scheduledEnd = workCenter.optString("afternoon_end", workCenter.getString("morning_end"));
                    shift = "afternoon";
                }
            }
            
            JSONObject record = new JSONObject();
            record.put("user_id", userId);
            record.put("company_id", companyId);
            record.put("work_center_id", workCenterId);
            record.put("clock_in_time", clockInTime);
            record.put("clock_in_latitude", lat);
            record.put("clock_in_longitude", lon);
            record.put("scheduled_shift_start", scheduledStart);
            record.put("scheduled_shift_end", scheduledEnd);
            record.put("shift_type", shift);
            
            URL url = new URL(supabaseUrl + "/rest/v1/time_records");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setRequestProperty("Prefer", "return=minimal");
            conn.setDoOutput(true);
            
            OutputStream os = conn.getOutputStream();
            os.write(record.toString().getBytes());
            os.flush();
            os.close();
            
            int responseCode = conn.getResponseCode();
            return responseCode == 201;
            
        } catch (Exception e) {
            Log.e(TAG, "Error al crear registro de entrada", e);
            return false;
        }
    }

    private boolean updateClockOutRecord(String recordId, double lat, double lon, String supabaseUrl, String supabaseKey) {
        try {
            SimpleDateFormat isoFormat = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.getDefault());
            isoFormat.setTimeZone(TimeZone.getTimeZone("UTC"));
            String clockOutTime = isoFormat.format(new Date());
            
            JSONObject update = new JSONObject();
            update.put("clock_out_time", clockOutTime);
            update.put("clock_out_latitude", lat);
            update.put("clock_out_longitude", lon);
            
            URL url = new URL(supabaseUrl + "/rest/v1/time_records?id=eq." + recordId);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("PATCH");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            
            OutputStream os = conn.getOutputStream();
            os.write(update.toString().getBytes());
            os.flush();
            os.close();
            
            int responseCode = conn.getResponseCode();
            
            if (responseCode == 204) {
                showClockNotification("✅ Fichaje de Salida Automático", 
                    "Has fichado salida automáticamente", true);
                Log.d(TAG, "✅ Fichaje de salida exitoso");
                return true;
            }
            
            return false;
            
        } catch (Exception e) {
            Log.e(TAG, "Error al actualizar registro de salida", e);
            return false;
        }
    }

    private void showClockNotification(String title, String message, boolean vibrate) {
        try {
            Intent intent = new Intent(this, MainActivity.class);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 0, intent, PendingIntent.FLAG_IMMUTABLE
            );
            
            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(message)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE);
            
            if (notificationManager != null) {
                notificationManager.notify((int) System.currentTimeMillis(), builder.build());
            }
            
            if (vibrate && vibrator != null) {
                long[] pattern = {0, 200, 100, 200};
                vibrator.vibrate(pattern, -1);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al mostrar notificación", e);
        }
    }

    private void startAutoClockChecker() {
        autoClockHandler = new Handler(Looper.getMainLooper());
        autoClockRunnable = new Runnable() {
            @Override
            public void run() {
                if (lastKnownLocation != null) {
                    checkAutoClockInOut(lastKnownLocation.getLatitude(), lastKnownLocation.getLongitude());
                }
                autoClockHandler.postDelayed(this, 60000); // Verificar cada 60 segundos
            }
        };
        autoClockHandler.post(autoClockRunnable);
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {
        Log.d(TAG, "Provider status changed: " + provider + " status: " + status);
    }

    @Override
    public void onProviderEnabled(String provider) {
        Log.d(TAG, "Provider enabled: " + provider);
        updateNotification("GPS activado", "Rastreando ubicación");
    }

    @Override
    public void onProviderDisabled(String provider) {
        Log.d(TAG, "Provider disabled: " + provider);
        updateNotification("GPS desactivado", "Active el GPS para continuar");
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        Log.d(TAG, "LocationService onDestroy");
        
        if (autoClockHandler != null && autoClockRunnable != null) {
            autoClockHandler.removeCallbacks(autoClockRunnable);
        }
        
        // Detener actualizaciones de ubicación
        if (locationManager != null) {
            locationManager.removeUpdates(this);
        }
        
        // Liberar WakeLock
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        
        stopForeground(true);
    }

    private void saveLocationToPreferences(double latitude, double longitude, float accuracy) {
        SharedPreferences prefs = getSharedPreferences("LocationData", MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        
        editor.putLong("latitude", Double.doubleToRawLongBits(latitude));
        editor.putLong("longitude", Double.doubleToRawLongBits(longitude));
        editor.putFloat("accuracy", accuracy);
        editor.putLong("timestamp", System.currentTimeMillis());
        editor.apply();
    }

    private Notification createNotification(String title, String text) {
        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            0,
            notificationIntent,
            PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    private void updateNotification(String title, String text) {
        if (notificationManager != null) {
            Notification notification = createNotification(title, text);
            notificationManager.notify(NOTIFICATION_ID, notification);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel serviceChannel = new NotificationChannel(
                    CHANNEL_ID,
                    "Servicio de Ubicación",
                    NotificationManager.IMPORTANCE_LOW
            );
            serviceChannel.setDescription("Mantiene el rastreo de ubicación activo en segundo plano");
            NotificationChannel alertChannel = new NotificationChannel(
                    ALERT_CHANNEL_ID,
                    "Alertas de Fichaje",
                    NotificationManager.IMPORTANCE_HIGH
            );
            alertChannel.setDescription("Notificaciones de fichaje y recordatorios");
            alertChannel.enableVibration(true);
            alertChannel.setVibrationPattern(new long[]{0, 200, 100, 200});
            alertChannel.setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
            );

            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(serviceChannel);
                manager.createNotificationChannel(alertChannel);
            }
        }
    }
}
