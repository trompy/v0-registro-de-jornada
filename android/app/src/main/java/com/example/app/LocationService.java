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
import com.baadudox.registrojornada.MainActivity;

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
    private volatile boolean isProcessingClockAction = false;
    private volatile long clockActionStartedAt = 0L;
    private String lastClockAction = "";
    private long lastClockActionTime = 0;
    private String lastReminderAction = "";
    private long lastReminderTime = 0;
    private long lastPushPollAt = 0;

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
        lastLocationUpdateAt = System.currentTimeMillis();
        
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

    // ===== Anti-rebote geocerca =====
    private int outOfRangeCount = 0;
    private long lastGeofenceOutAt = 0L;
    // Ultima lectura fuera de rango: si la siguiente es exactamente igual, es el
    // mismo fix cacheado re-alimentado (punto congelado ~202m del centro) y no cuenta.
    private double lastOutOfRangeLat = Double.NaN;
    private double lastOutOfRangeLon = Double.NaN;
    // Throttle para pedir un fix fresco cuando el ultimo esta congelado.
    private long lastFreshFixRequestAt = 0L;
    // Ultima vez que el proveedor mando un fix (detecta sesion GPS muerta en background).
    private long lastLocationUpdateAt = 0L;
    private long lastReRegisterAt = 0L;
    // Coordenada exacta que se repite (detecta un fix "congelado" re-alimentado).
    private double frozenLat = Double.NaN;
    private double frozenLon = Double.NaN;
    private long frozenSince = 0L;
    private void checkAutoClockInOut(double latitude, double longitude) {
        // Evitar procesamiento concurrente (red de seguridad: si lleva >3 min, se reinicia solo)
        if (isProcessingClockAction && System.currentTimeMillis() - clockActionStartedAt > 3 * 60 * 1000L) {
            Log.w(TAG, "Accion de fichaje bloqueada mas de 3 min: forzando reinicio del flag");
            ALog.d(getFilesDir(), "RESET flag proceso (>3 min bloqueado)");
            isProcessingClockAction = false;
        }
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

        ALog.d(getFilesDir(), String.format(Locale.US,
                "CHECK lat=%.5f lon=%.5f auto=%s", latitude, longitude, autoClockEnabled));

        // Ejecutar en un hilo separado para no bloquear el hilo principal
        new Thread(() -> {
            try {
                isProcessingClockAction = true;
                clockActionStartedAt = System.currentTimeMillis();
                
                // 1. Obtener centros de trabajo activos
                JSONArray workCenters = fetchWorkCenters(supabaseUrl, supabaseKey, companyId, userId);
                if (workCenters == null || workCenters.length() == 0) {
                    Log.d(TAG, "No hay centros de trabajo disponibles");
                    ALog.d(getFilesDir(), "FALLO centros_rpc=" + (workCenters == null ? "error" : "vacio"));
                    return;
                }
                
                // 2. Buscar centro más cercano dentro del rango
                JSONObject nearestCenter = findNearestWorkCenter(workCenters, latitude, longitude);
                
                // 3. Verificar si hay un registro activo (sin clock_out)
                JSONObject activeRecord = fetchActiveTimeRecord(supabaseUrl, supabaseKey, userId);

                ALog.d(getFilesDir(), "NEAREST=" + (nearestCenter != null ? nearestCenter.optString("name") : "null")
                        + " ACTIVE=" + (activeRecord != null ? "si" : "no"));

                // Fix congelado: cerca de un centro pero el ultimo fix es viejo (el
                // proveedor re-alimenta la misma coordenada y no se avanza) -> pedir
                // uno fresco. Cubre "llegue al centro pero no ficha por ubicacion vieja".
                if (autoClockEnabled && nearestCenter == null && lastKnownLocation != null) {
                    long fixAgeMs = System.currentTimeMillis() - lastKnownLocation.getTime();
                    if (fixAgeMs > 120_000L
                            && System.currentTimeMillis() - lastFreshFixRequestAt > 5 * 60 * 1000L) {
                        float minDist = Float.MAX_VALUE;
                        JSONObject closest = null;
                        for (int i = 0; i < workCenters.length(); i++) {
                            JSONObject wc = workCenters.getJSONObject(i);
                            float[] r = new float[1];
                            Location.distanceBetween(latitude, longitude,
                                    wc.getDouble("latitude"), wc.getDouble("longitude"), r);
                            if (r[0] < minDist) {
                                minDist = r[0];
                                closest = wc;
                            }
                        }
                        if (closest != null && minDist < 600f && isWorkingDay(closest)) {
                            JSONObject eff = getEffectiveScheduleForToday();
                            boolean inWindow = eff != null
                                    ? isWithinEffectiveSegments(eff, CLOCK_IN_TOLERANCE_MINUTES)
                                    : isWithinScheduleWithTolerance(closest);
                            if (inWindow) {
                                lastFreshFixRequestAt = System.currentTimeMillis();
                                try {
                                    locationManager.requestSingleUpdate(LocationManager.GPS_PROVIDER,
                                            LocationService.this, Looper.getMainLooper());
                                    locationManager.requestSingleUpdate(LocationManager.NETWORK_PROVIDER,
                                            LocationService.this, Looper.getMainLooper());
                                } catch (Exception e) {
                                    Log.w(TAG, "requestSingleUpdate fallo", e);
                                }
                                ALog.d(getFilesDir(), String.format(Locale.US,
                                        "FIX fresco solicitado age=%ds dist=%.0fm a %s",
                                        fixAgeMs / 1000, minDist, closest.optString("name")));
                            }
                        }
                    }
                }

                if (autoClockEnabled) {
                    // 4. Decidir acción: fichar entrada, fichar salida, o nada
                    if (activeRecord != null) {
                        // Ya está fichado, verificar si debe fichar salida
                        handleClockOut(activeRecord, nearestCenter, workCenters, latitude, longitude, supabaseUrl, supabaseKey);
                    } else if (nearestCenter != null) {
                        // No está fichado, verificar si debe fichar entrada
                        if (isFixStaleForClockIn(lastKnownLocation)) {
                            // Entrada bloqueada: el fix no es fiable (viejo, impreciso o
                            // congelado). Pedimos uno nuevo en vez de fichar en falso.
                            ALog.d(getFilesDir(), String.format(Locale.US,
                                    "CLOCK_IN rechazado: fix no fiable (age=%ds acc=%.0fm)",
                                    lastKnownLocation != null
                                            ? (System.currentTimeMillis() - lastKnownLocation.getTime()) / 1000 : -1,
                                    lastKnownLocation != null && lastKnownLocation.hasAccuracy()
                                            ? lastKnownLocation.getAccuracy() : -1));
                            Log.w(TAG, "Entrada bloqueada por fix GPS no fiable");
                            requestFreshFix(60_000L);
                        } else {
                            handleClockIn(nearestCenter, latitude, longitude, userId, companyId, supabaseUrl, supabaseKey);
                        }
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

    /**
     * Un fix sirve para fichar la entrada solo si es fresco, preciso y no esta
     * congelado. Sin esta comprobacion un fix de hace horas (p. ej. el proveedor
     * re-alimentando siempre la misma coordenada) autorizaria fichajes fantasma.
     */
    private boolean isFixStaleForClockIn(Location loc) {
        if (loc == null) return true;

        long ageMs = System.currentTimeMillis() - loc.getTime();
        if (ageMs > 120_000L) return true;          // fix de mas de 2 minutos
        if (loc.hasAccuracy() && loc.getAccuracy() > 50f) return true; // precision mala

        // Misma coordenada exacta durante muchos minutos -> fix congelado
        if (!Double.isNaN(frozenLat)
                && frozenLat == loc.getLatitude() && frozenLon == loc.getLongitude()) {
            if (frozenSince > 0 && System.currentTimeMillis() - frozenSince > 10 * 60_000L) {
                return true;
            }
        } else {
            frozenLat = loc.getLatitude();
            frozenLon = loc.getLongitude();
            frozenSince = System.currentTimeMillis();
        }
        return false;
    }

    /** Pide un fix nuevo al proveedor, con throttle para no spamear. */
    private void requestFreshFix(long throttleMs) {
        if (System.currentTimeMillis() - lastFreshFixRequestAt < throttleMs) return;
        lastFreshFixRequestAt = System.currentTimeMillis();
        try {
            if (locationManager != null) {
                locationManager.requestSingleUpdate(LocationManager.GPS_PROVIDER,
                        LocationService.this, Looper.getMainLooper());
                locationManager.requestSingleUpdate(LocationManager.NETWORK_PROVIDER,
                        LocationService.this, Looper.getMainLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "requestSingleUpdate fallo", e);
        }
    }

    private void handleClockIn(JSONObject workCenter, double lat, double lon, String userId, String companyId, String supabaseUrl, String supabaseKey) {
        try {
            if (System.currentTimeMillis() - lastGeofenceOutAt < 10 * 60 * 1000L) {
                Log.d(TAG, "Cool-down anti-rebote: se omite re-entrada automatica");
                ALog.d(getFilesDir(), "GATE cooldown_reentrada (salida hace <10 min)");
                return;
            }
            String centerName = workCenter.getString("name");
            String centerId = workCenter.getString("id");
            
            // Verificar día laborable
            JSONObject effToday = getEffectiveScheduleForToday();
            if (effToday != null ? effectiveIsDayOff(effToday) : !isWorkingDay(workCenter)) {
                Log.d(TAG, "No es día laborable en " + centerName);
                ALog.d(getFilesDir(), "GATE no_laborable en " + centerName);
                return;
            }
            
            // Verificar horario
            if (effToday != null
                        ? !isWithinEffectiveSegments(effToday, CLOCK_IN_TOLERANCE_MINUTES)
                        : !isWithinScheduleWithTolerance(workCenter)) {
                Log.d(TAG, "Fuera de horario en " + centerName);
                ALog.d(getFilesDir(), "GATE fuera_de_horario en " + centerName);
                return;
            }
            // Bloquear entrada en festivos y vacaciones
            if (isTodayHoliday(companyId, supabaseUrl, supabaseKey)) {
                Log.d(TAG, "Hoy es festivo, rechazando entrada en " + centerName);
                ALog.d(getFilesDir(), "GATE festivo");
                if (shouldSendReminder("holiday_block_" + centerId)) {
                    showClockNotification("Hoy es Festivo", "Hoy no se ficha: dia festivo. Disfruta del dia libre.", true);
                }
                return;
            }

            if (isOnVacationToday(userId, supabaseUrl, supabaseKey)) {
                Log.d(TAG, "Empleado de vacaciones, rechazando entrada en " + centerName);
                ALog.d(getFilesDir(), "GATE vacaciones");
                if (shouldSendReminder("vacation_block")) {
                    showClockNotification("Estas de Vacaciones", "No se puede fichar durante tus vacaciones.", true);
                }
                return;
            }

            // Turno partido: si la tarde de HOY ya esta fichada, no reintentar la entrada.
            // Evita la notificacion falsa "Has fichado entrada" cuando el RPC devuelve
            // el registro existente sin crear nada nuevo (11 veces el 2026-12-17).
            if (Calendar.getInstance().get(Calendar.HOUR_OF_DAY) >= 14) {
                JSONObject latest = fetchLatestTimeRecordToday(supabaseUrl, supabaseKey, userId, companyId);
                if (latest != null && !latest.isNull("afternoon_clock_in_time")) {
                    Log.d(TAG, "Tarde ya fichada hoy, omitiendo reentrada en " + centerName);
                    ALog.d(getFilesDir(), "GATE tarde_ya_fichada en " + centerName);
                    return;
                }
            }

            // Evitar fichar múltiples veces en poco tiempo
            if (lastClockAction.equals("clock_in_" + centerId) && 
                (System.currentTimeMillis() - lastClockActionTime) < 300000) { // 5 minutos
                Log.d(TAG, "Ya se fichó entrada recientemente en " + centerName);
                ALog.d(getFilesDir(), "GATE duplicado_5min en " + centerName);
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
                ALog.d(getFilesDir(), "CLOCK_IN OK en " + centerName);
            } else {
                ALog.d(getFilesDir(), "CLOCK_IN FALLIDO (rpc sin resultado) en " + centerName);
            }
            
        } catch (Exception e) {
            Log.e(TAG, "Error al manejar fichaje de entrada", e);
        }
    }

    private void handleClockOut(JSONObject activeRecord, JSONObject nearestCenter, JSONArray workCenters, double lat, double lon, String supabaseUrl, String supabaseKey) {
        try {
            String recordId = activeRecord.getString("id");
            String workCenterId = activeRecord.optString("work_center_id", "");

            // 1) Proteccion: nunca cerrar automaticamente en los primeros 10 min tras la entrada
            // Turno partido: si la tarde esta abierta, la SESION actual empezo en
            // afternoon_clock_in_time (no en la manana de hace horas)
            String inTime = activeRecord.optString("clock_in_time", "");
            if (!activeRecord.isNull("afternoon_clock_in_time") && activeRecord.isNull("afternoon_clock_out_time")) {
                inTime = activeRecord.optString("afternoon_clock_in_time", inTime);
            }
            if (inTime.length() >= 19) {
                try {
                    SimpleDateFormat utc = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
                    utc.setTimeZone(TimeZone.getTimeZone("UTC"));
                    Date inDate = utc.parse(inTime.substring(0, 19));
                    if (inDate != null && System.currentTimeMillis() - inDate.getTime() < 10 * 60 * 1000) {
                        Log.d(TAG, "Salida auto omitida: entrada hace menos de 10 min");
                        return;
                    }
                } catch (Exception pe) {
                    Log.e(TAG, "Parse clock_in_time", pe);
                }
            }

            // 2) Cierre por ALEJAMIENTO: distancia real al centro DEL REGISTRO, con precision GPS y margen
            JSONObject ownCenter = null;
            if (workCenters != null) {
                for (int i = 0; i < workCenters.length(); i++) {
                    JSONObject wc = workCenters.getJSONObject(i);
                    if (workCenterId.equals(wc.optString("id"))) { ownCenter = wc; break; }
                }
            }
            if (ownCenter != null) {
                float[] res = new float[1];
                Location.distanceBetween(lat, lon, ownCenter.getDouble("latitude"), ownCenter.getDouble("longitude"), res);
                float distance = res[0];
                float accuracy = lastKnownLocation != null ? lastKnownLocation.getAccuracy() : 0f;
                long fixAgeMs = lastKnownLocation != null
                        ? System.currentTimeMillis() - lastKnownLocation.getTime() : Long.MAX_VALUE;
                int maxDistance = ownCenter.optInt("max_distance_meters", 100);
                float effective = distance - accuracy;
                if (accuracy > 25f) {
                    // Precision mala: no suma ni mantiene el conteo (evita acumular lecturas viejas)
                    outOfRangeCount = 0;
                    lastOutOfRangeLat = Double.NaN;
                    lastOutOfRangeLon = Double.NaN;
                    Log.d(TAG, "Precision GPS > 25m: no se decide cierre por alejamiento");
                    ALog.d(getFilesDir(), String.format(Locale.US,
                            "SALIDA sin decidir: precision %.0fm > 25m (dist %.0fm)", accuracy, distance));
                } else if (fixAgeMs > 120_000L) {
                    // Fix congelado/viejo (ultimo conocido re-alimentado en cada tick):
                    // decidir solo con ubicaciones frescas evita cierres fantasma
                    outOfRangeCount = 0;
                    lastOutOfRangeLat = Double.NaN;
                    lastOutOfRangeLon = Double.NaN;
                    Log.d(TAG, "Fix de ubicacion viejo (" + (fixAgeMs / 1000) + "s): no se decide cierre por alejamiento");
                    ALog.d(getFilesDir(), String.format(Locale.US,
                            "SALIDA sin decidir: fix_viejo age=%ds (dist %.0fm)", fixAgeMs / 1000, distance));
                } else if (effective > maxDistance + 50) {
                    if (!Double.isNaN(lastOutOfRangeLat)
                            && Math.abs(lastOutOfRangeLat - lat) < 1e-5
                            && Math.abs(lastOutOfRangeLon - lon) < 1e-5) {
                        // Mismo punto exacto que la lectura fuera de rango anterior:
                        // es el mismo fix cacheado re-alimentado, no cuenta
                        ALog.d(getFilesDir(), String.format(Locale.US,
                                "SALIDA sin decidir: fix_repetido (dist %.0fm)", distance));
                    } else {
                        outOfRangeCount++;
                        lastOutOfRangeLat = lat;
                        lastOutOfRangeLon = lon;
                        Log.d(TAG, "Fuera de radio " + outOfRangeCount + "/3 (dist " + Math.round(distance) + "m, prec " + Math.round(accuracy) + "m, max " + maxDistance + "m)");
                        ALog.d(getFilesDir(), String.format(Locale.US,
                                "SALIDA fuera_radio %d/3 dist=%.0fm prec=%.0fm max=%dm", outOfRangeCount, distance, accuracy, maxDistance));
                        if (outOfRangeCount >= 3) {
                            Log.d(TAG, "Cierre por alejamiento confirmado (3 lecturas) en " + ownCenter.optString("name"));
                            Log.d(TAG, String.format("Cierre por alejamiento: %.0fm (prec %.0fm, max %dm) en %s",
                                distance, accuracy, maxDistance, ownCenter.optString("name")));
                            updateClockOutRecord(recordId, lat, lon, supabaseUrl, supabaseKey);
                            outOfRangeCount = 0;
                            lastOutOfRangeLat = Double.NaN;
                            lastOutOfRangeLon = Double.NaN;
                            lastGeofenceOutAt = System.currentTimeMillis();
                            return;
                        }
                    }
                } else {
                    outOfRangeCount = 0;
                    lastOutOfRangeLat = Double.NaN;
                    lastOutOfRangeLon = Double.NaN;
                }
                if (shouldClockOutByTime(activeRecord, ownCenter)) {
                    Log.d(TAG, "Fin de turno (horario efectivo), cerrando");
                    ALog.d(getFilesDir(), "CLOCK_OUT fin_de_turno automatico");
                    updateClockOutRecord(recordId, lat, lon, supabaseUrl, supabaseKey);
                    return;
                }
                Log.d(TAG, String.format("Dentro del radio del centro del registro (%.0fm), sin cierre", distance));
                return;
            }

            // 3) El centro del registro no esta activo: NO cerrar por distancia, solo por hora
            if (nearestCenter != null && shouldClockOutByTime(activeRecord, nearestCenter)) {
                Log.d(TAG, "Centro del registro inactivo; cierre solo por hora");
                updateClockOutRecord(recordId, lat, lon, supabaseUrl, supabaseKey);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al manejar fichaje de salida", e);
        }
    }

    private String getTodayISO() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** True si HOY es festivo para la empresa. Fail-open: error tecnico => false. */
        private boolean isTodayHoliday(String companyId, String supabaseUrl, String supabaseKey) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_is_holiday");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_company_id", companyId);
            body.put("p_date", getTodayISO());
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int code = conn.getResponseCode();
            if (code != 200) {
                Log.e(TAG, "auto_clock_is_holiday HTTP " + code);
                return false;
            }
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) { sb.append(line); }
            reader.close();
            boolean holiday = Boolean.parseBoolean(sb.toString().trim());
            if (holiday) Log.d(TAG, "Hoy es festivo");
            return holiday;
        } catch (Exception e) {
            Log.e(TAG, "Error al consultar festivos", e);
            return false;
        }
    }

    /** True si el usuario tiene vacaciones aprobadas que incluyen HOY. Fail-open. */
        private boolean isOnVacationToday(String userId, String supabaseUrl, String supabaseKey) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_is_vacation");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_user_id", userId);
            body.put("p_date", getTodayISO());
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int code = conn.getResponseCode();
            if (code != 200) {
                Log.e(TAG, "auto_clock_is_vacation HTTP " + code);
                return false;
            }
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) { sb.append(line); }
            reader.close();
            boolean vac = Boolean.parseBoolean(sb.toString().trim());
            if (vac) Log.d(TAG, "Empleado de vacaciones hoy");
            return vac;
        } catch (Exception e) {
            Log.e(TAG, "Error al consultar vacaciones", e);
            return false;
        }
    }
    // ===== Horario efectivo (rotacion) =====
    private JSONObject getEffectiveScheduleForToday() {
        try {
            SharedPreferences prefs = getSharedPreferences("AutoClockSettings", MODE_PRIVATE);
            String payload = prefs.getString("effectiveScheduleWeek", "");
            if (payload == null || payload.isEmpty()) return null;
            JSONObject root = new JSONObject(payload);
            long syncedAt = root.optLong("synced_at", 0L);
            if (syncedAt == 0 || System.currentTimeMillis() - syncedAt > 8L * 24 * 3600 * 1000) {
                Log.d(TAG, "Horario efectivo caducado o ausente, usando horario del centro");
                return null;
            }
            JSONObject days = root.optJSONObject("days");
            if (days == null) return null;
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            JSONObject day = days.optJSONObject(today);
            if (day == null) return null;
            String source = day.optString("source", "center");
            if (!"rotation".equals(source) && !"exception".equals(source)) return null;
            return day;
        } catch (Exception e) {
            Log.e(TAG, "Error leyendo horario efectivo", e);
            return null;
        }
    }

    private boolean effectiveIsDayOff(JSONObject eff) {
        try {
            if (eff == null) return false;
            if (eff.optBoolean("is_day_off", false)) return true;
            JSONArray segs = eff.optJSONArray("segments");
            return segs == null || segs.length() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isWithinEffectiveSegments(JSONObject eff, int toleranceMinutes) {
        try {
            if (eff == null) return false;
            JSONArray segs = eff.optJSONArray("segments");
            if (segs == null || segs.length() == 0) return false;
            Calendar c = Calendar.getInstance();
            int now = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
            for (int i = 0; i < segs.length(); i++) {
                JSONObject s = segs.getJSONObject(i);
                int start = Math.max(0, timeToMinutes(s.optString("start", "")) - toleranceMinutes);
                int end = timeToMinutes(s.optString("end", ""));
                if (start >= 0 && end > start && now >= start && now <= end) return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private int effectiveLastEndMinutes(JSONObject eff) {
        try {
            if (eff == null) return -1;
            JSONArray segs = eff.optJSONArray("segments");
            if (segs == null || segs.length() == 0) return -1;
            int max = -1;
            for (int i = 0; i < segs.length(); i++) {
                int end = timeToMinutes(segs.getJSONObject(i).optString("end", ""));
                if (end > max) max = end;
            }
            return max;
        } catch (Exception e) {
            return -1;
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

        private static final int CLOCK_IN_TOLERANCE_MINUTES = 15;

    /** Convierte "HH:mm" o "HH:mm:ss" a minutos desde medianoche. */
    private int timeToMinutes(String time) {
        try {
            String[] p = time.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    /** True si estamos dentro del turno admitiendo hasta 15 min ANTES del inicio de cada tramo (manana y tarde). El fin de tramo sigue siendo estricto. */
    private boolean isWithinScheduleWithTolerance(JSONObject workCenter) {
        try {
            Calendar calendar = Calendar.getInstance();
            int now = calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE);

            int morningStart = timeToMinutes(workCenter.getString("morning_start"));
            int morningEnd = timeToMinutes(workCenter.getString("morning_end"));
            boolean inMorning = morningStart >= 0 && morningEnd > morningStart
                    && now >= (morningStart - CLOCK_IN_TOLERANCE_MINUTES) && now <= morningEnd;
            if (inMorning) return true;

            if ("split".equals(workCenter.optString("shift_type"))
                    && workCenter.has("afternoon_start") && !workCenter.isNull("afternoon_start")) {
                int afternoonStart = timeToMinutes(workCenter.getString("afternoon_start"));
                int afternoonEnd = timeToMinutes(workCenter.getString("afternoon_end"));
                boolean inAfternoon = afternoonStart >= 0 && afternoonEnd > afternoonStart
                        && now >= (afternoonStart - CLOCK_IN_TOLERANCE_MINUTES) && now <= afternoonEnd;
                return inAfternoon;
            }
            return false;
        } catch (Exception e) {
            Log.e(TAG, "Error al verificar horario con tolerancia", e);
            return isWithinSchedule(workCenter);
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

            JSONObject effToday = getEffectiveScheduleForToday();
            if (effToday != null
                    ? (effectiveIsDayOff(effToday)
                            || !isWithinEffectiveSegments(effToday, CLOCK_IN_TOLERANCE_MINUTES))
                    : (!isWorkingDay(nearestCenter) || !isWithinSchedule(nearestCenter))) {
                return;
            }
            if (isTodayHoliday(companyId, supabaseUrl, supabaseKey) || isOnVacationToday(userId, supabaseUrl, supabaseKey)) {
                Log.d(TAG, "Festivo o vacaciones: sin recordatorios hoy");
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

    /**
     * Salida automática con horario efectivo (rotación/excepción):
     * dia libre o sin tramos -> cerrar; dentro de un tramo -> no cerrar;
     * en pausa o despues del ultimo tramo -> cerrar.
     */
    private boolean effectiveShouldClockOutNow(JSONObject effOut) {
        try {
            boolean dayOff = effOut.optBoolean("is_day_off", false);
            JSONArray segs = effOut.optJSONArray("segments");
            int n = segs == null ? 0 : segs.length();
            if (dayOff || n == 0) return true;

            Calendar cNow = Calendar.getInstance();
            int nowMin = cNow.get(Calendar.HOUR_OF_DAY) * 60 + cNow.get(Calendar.MINUTE);

            int endsPassed = 0;
            for (int i = 0; i < n; i++) {
                JSONObject s = segs.getJSONObject(i);
                int st = timeToMinutes(s.optString("start", ""));
                int en = timeToMinutes(s.optString("end", ""));
                if (st >= 0 && en > st && nowMin >= st && nowMin <= en) return false;
                if (en >= 0 && nowMin >= en) endsPassed++;
            }
            return endsPassed > 0;
        } catch (Exception e) {
            Log.e(TAG, "Error en effectiveShouldClockOutNow", e);
            return false;
        }
    }
    private boolean shouldClockOutByTime(JSONObject activeRecord, JSONObject workCenter) {
JSONObject effOut = getEffectiveScheduleForToday();
        if (effOut != null) {
            // No cerrar por tiempo registros de dias anteriores.
            // clock_in_time llega en UTC: comparar su FECHA LOCAL con la de hoy
            // (sin esto, los fichajes entre 00:00 y 02:00 locales nunca cierran por hora).
            String inTime = activeRecord.optString("clock_in_time", "");
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            if (inTime.length() >= 19) {
                try {
                    SimpleDateFormat utcFmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
                    utcFmt.setTimeZone(TimeZone.getTimeZone("UTC"));
                    Date inDate = utcFmt.parse(inTime.substring(0, 19));
                    if (inDate != null) {
                        String inLocalDate = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(inDate);
                        if (!inLocalDate.equals(today)) return false;
                    }
                } catch (Exception pe) {
                    Log.e(TAG, "Parse clock_in_time (salida)", pe);
                }
            }
            return effectiveShouldClockOutNow(effOut);
        }        try {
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

        private JSONArray fetchWorkCenters(String supabaseUrl, String supabaseKey, String companyId, String userId) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_work_centers");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_company_id", companyId);
            body.put("p_user_id", userId);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) response.append(line);
                in.close();
                return new JSONArray(response.toString());
            }
            Log.e(TAG, "auto_clock_work_centers HTTP " + responseCode);
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener centros (RPC)", e);
        }
        return null;
    }

        private JSONObject fetchActiveTimeRecord(String supabaseUrl, String supabaseKey, String userId) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_active_record");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_user_id", userId);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) response.append(line);
                in.close();
                String resp = response.toString().trim();
                if (!resp.isEmpty() && !resp.equals("null")) return new JSONObject(resp);
            } else {
                Log.e(TAG, "auto_clock_active_record HTTP " + responseCode);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener registro activo (RPC)", e);
        }
        return null;
    }

        private JSONObject fetchLatestTimeRecordToday(String supabaseUrl, String supabaseKey, String userId, String companyId) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_latest_record_today");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_user_id", userId);
            body.put("p_company_id", companyId);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) response.append(line);
                in.close();
                String resp = response.toString().trim();
                if (!resp.isEmpty() && !resp.equals("null")) return new JSONObject(resp);
            } else {
                Log.e(TAG, "auto_clock_latest_record_today HTTP " + responseCode);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error al obtener último registro de hoy (RPC)", e);
        }
        return null;
    }

    /** Tramo efectivo (rotación/excepción) que corresponde fichar AHORA, o null. */
    private String[] pickEffectiveSegmentNow(JSONObject eff) {
        try {
            if (eff == null || "center".equals(eff.optString("source", "center"))) return null;
            if (eff.optBoolean("is_day_off", false)) return null;
            JSONArray segs = eff.optJSONArray("segments");
            if (segs == null || segs.length() == 0) return null;
            Calendar c = Calendar.getInstance();
            int nowMin = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
            for (int i = 0; i < segs.length(); i++) {
                JSONObject s = segs.getJSONObject(i);
                int st = timeToMinutes(s.optString("start", ""));
                int en = timeToMinutes(s.optString("end", ""));
                if (st >= 0 && en > st && nowMin >= st && nowMin <= en)
                    return new String[]{s.optString("start"), s.optString("end")};
            }
            for (int i = 0; i < segs.length(); i++) {
                JSONObject s = segs.getJSONObject(i);
                int st = timeToMinutes(s.optString("start", ""));
                if (st >= 0 && nowMin < st)
                    return new String[]{s.optString("start"), s.optString("end")};
            }
        } catch (Exception e) {
            Log.e(TAG, "pickEffectiveSegmentNow", e);
        }
        return null;
    }
        private boolean createClockInRecord(String userId, String companyId, String workCenterId, double lat, double lon, JSONObject workCenter, String supabaseUrl, String supabaseKey) {
        try {
            Calendar calendar = Calendar.getInstance();
            int hour = calendar.get(Calendar.HOUR_OF_DAY);
            boolean isMorningShift = hour < 14;

            String shiftType = workCenter.optString("shift_type", "single");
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

            // Rotación: el tramo efectivo manda sobre el horario del centro
            String[] effSeg = pickEffectiveSegmentNow(getEffectiveScheduleForToday());
            if (effSeg != null) {
                scheduledStart = effSeg[0];
                scheduledEnd = effSeg[1];
            }

            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_clock_in");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_user_id", userId);
            body.put("p_company_id", companyId);
            body.put("p_work_center_id", workCenterId);
            body.put("p_lat", lat);
            body.put("p_lon", lon);
            body.put("p_scheduled_start", scheduledStart);
            body.put("p_scheduled_end", scheduledEnd);
            body.put("p_shift_type", shift);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) response.append(line);
                in.close();
                String resp = response.toString().trim();
                return !resp.isEmpty() && !resp.equals("null");
            }
            Log.e(TAG, "auto_clock_clock_in HTTP " + responseCode);
            ALog.d(getFilesDir(), "RPC clock_in HTTP " + responseCode);
            return false;
        } catch (Exception e) {
            Log.e(TAG, "Error al crear registro de entrada (RPC)", e);
            ALog.d(getFilesDir(), "RPC clock_in ERROR " + e);
            return false;
        }
    }

        private boolean updateClockOutRecord(String recordId, double lat, double lon, String supabaseUrl, String supabaseKey) {
        try {
            URL url = new URL(supabaseUrl + "/rest/v1/rpc/auto_clock_clock_out");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            conn.setDoOutput(true);
            JSONObject body = new JSONObject();
            body.put("p_record_id", recordId);
            body.put("p_lat", lat);
            body.put("p_lon", lon);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes());
            os.flush();
            os.close();
            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                showClockNotification("✅ Fichaje de Salida Automático",
                    "Has fichado salida automáticamente", true);
                Log.d(TAG, "✅ Fichaje de salida exitoso");
                return true;
            }
            Log.e(TAG, "auto_clock_clock_out HTTP " + responseCode);
            ALog.d(getFilesDir(), "RPC clock_out HTTP " + responseCode);
            return false;
        } catch (Exception e) {
            Log.e(TAG, "Error al actualizar registro de salida (RPC)", e);
            ALog.d(getFilesDir(), "RPC clock_out ERROR " + e);
            return false;
        }
    }

    /**
     * Consulta mensajes pendientes en push_outbox y los muestra como notificación local.
     * Alternativa a FCM/HMS para dispositivos sin Google Play Services (p.ej. Huawei P40):
     * el trigger de la BD encola y este servicio (24/7 en primer plano) los entrega.
     */
    private void checkPendingPushes() {
        long now = System.currentTimeMillis();
        if (now - lastPushPollAt < 45_000L) return;
        lastPushPollAt = now;

        SharedPreferences prefs = getSharedPreferences("AutoClockSettings", MODE_PRIVATE);
        String userId = prefs.getString("userId", "");
        String supabaseUrl = prefs.getString("supabaseUrl", "");
        String supabaseKey = prefs.getString("supabaseKey", "");
        if (userId.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) return;

        new Thread(() -> {
            try {
                URL url = new URL(supabaseUrl + "/rest/v1/rpc/get_my_pending_pushes");
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(15000);
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("apikey", supabaseKey);
                conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
                conn.setDoOutput(true);
                JSONObject body = new JSONObject();
                body.put("p_user_id", userId);
                body.put("p_limit", 10);
                OutputStream os = conn.getOutputStream();
                os.write(body.toString().getBytes("UTF-8"));
                os.flush();
                os.close();

                int responseCode = conn.getResponseCode();
                if (responseCode != 200) {
                    Log.w(TAG, "get_my_pending_pushes HTTP " + responseCode);
                    return;
                }

                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) sb.append(line);
                in.close();

                JSONArray pending = new JSONArray(sb.toString());
                if (pending.length() == 0) return;

                JSONArray ids = new JSONArray();
                for (int i = 0; i < pending.length(); i++) {
                    JSONObject item = pending.getJSONObject(i);
                    ids.put(item.getString("id"));
                    showClockNotification(
                            item.optString("title", "Aviso"),
                            item.optString("body", ""), true);
                    Log.d(TAG, "Push outbox mostrado: " + item.optString("title"));
                }

                // Marcar como entregados
                HttpURLConnection conn2 = (HttpURLConnection) new URL(supabaseUrl + "/rest/v1/rpc/mark_push_delivered").openConnection();
                conn2.setConnectTimeout(10000);
                conn2.setReadTimeout(15000);
                conn2.setRequestMethod("POST");
                conn2.setRequestProperty("Content-Type", "application/json");
                conn2.setRequestProperty("apikey", supabaseKey);
                conn2.setRequestProperty("Authorization", "Bearer " + supabaseKey);
                conn2.setDoOutput(true);
                JSONObject body2 = new JSONObject();
                body2.put("p_ids", ids);
                body2.put("p_user_id", userId);
                OutputStream os2 = conn2.getOutputStream();
                os2.write(body2.toString().getBytes("UTF-8"));
                os2.flush();
                os2.close();
                int rc2 = conn2.getResponseCode();
                if (rc2 != 200 && rc2 != 204) {
                    Log.w(TAG, "mark_push_delivered HTTP " + rc2);
                }
            } catch (Exception e) {
                Log.e(TAG, "Error consultando push_outbox", e);
            }
        }, "PushPoll").start();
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
        WatchdogReceiver.scheduleNext(this); // watchdog anti-kill
        autoClockHandler = new Handler(Looper.getMainLooper());
        autoClockRunnable = new Runnable() {
            @Override
            public void run() {
                long now = System.currentTimeMillis();
                long fixAge = lastLocationUpdateAt > 0 ? now - lastLocationUpdateAt : Long.MAX_VALUE;
                if (fixAge > 180_000 && now - lastReRegisterAt > 120_000) {
                    lastReRegisterAt = now;
                    ALog.d(getFilesDir(), "GPS sin fix desde " + (fixAge / 60000) + " min, re-registro del proveedor");
                    Log.d(TAG, "Re-registrando proveedores de ubicacion (fix viejo: " + (fixAge / 60000) + " min)");
                    try {
                        if (locationManager != null) {
                            locationManager.removeUpdates(LocationService.this);
                            startLocationUpdates();
                            requestFreshFix(30000); // un fix nuevo para desbloquear
                        }
                    } catch (Exception e) {
                        Log.e(TAG, "Error re-registrando ubicacion", e);
                    }
                }
                if (lastKnownLocation != null) {
                    checkAutoClockInOut(lastKnownLocation.getLatitude(), lastKnownLocation.getLongitude());
                }
                checkPendingPushes();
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
        WatchdogReceiver.scheduleNext(this); // reprogramar aunque nos destruyan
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
