package com.example.app;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.huawei.hms.aaid.HmsInstanceId;
import com.huawei.hms.common.ApiException;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

/**
 * Plugin nativo para Huawei Push Kit (HMS).
 * Alternativa a FCM en dispositivos Huawei sin Google Play Services.
 * Requiere android/app/src/main/assets/agconnect-services.json (de AppGallery Connect).
 */
@CapacitorPlugin(name = "HuaweiPushPlugin")
public class HuaweiPushPlugin extends Plugin {
    private static final String TAG = "HuaweiPush";
    private static final String AGCONNECT_FILE = "agconnect-services.json";
    private static final String TOKEN_SCOPE = "HCM";

    /**
     * Lee el app_id de agconnect-services.json desde assets.
     * No usamos el plugin AGC de Gradle para evitar incompatibilidades con AGP 8.
     */
    private String readAppId() throws Exception {
        try (InputStream is = getContext().getAssets().open(AGCONNECT_FILE)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            JSONObject root = new JSONObject(bos.toString("UTF-8"));
            if (root.has("client")) {
                return root.getJSONObject("client").optString("app_id", null);
            }
            // Formato alternativo de versiones nuevas
            if (root.has("agconnect")) {
                return root.getJSONObject("agconnect").optString("app_id", null);
            }
            return null;
        }
    }

    /**
     * Devuelve el token de Push Kit (obtiene appId del JSON de AGC).
     * Debe llamarse en hilo secundario (getToken bloquea).
     */
    @PluginMethod
    public void getToken(PluginCall call) {
        new Thread(() -> {
            try {
                String appId = readAppId();
                if (appId == null || appId.isEmpty()) {
                    call.reject("agconnect-services.json ausente o sin app_id");
                    return;
                }
                Log.d(TAG, "Obteniendo token HMS, app_id=" + appId.substring(0, Math.min(6, appId.length())) + "...");
                String token = HmsInstanceId.getInstance(getContext()).getToken(appId, TOKEN_SCOPE);
                if (token == null || token.isEmpty()) {
                    call.reject("Token HMS vacío (¿Push Kit activado en AGC?)");
                    return;
                }
                JSObject ret = new JSObject();
                ret.put("token", token);
                Log.i(TAG, "Token HMS obtenido (" + token.length() + " chars)");
                call.resolve(ret);
            } catch (ApiException e) {
                Log.e(TAG, "getToken ApiException: " + e.getStatusCode(), e);
                call.reject("ApiException " + e.getStatusCode(), String.valueOf(e.getStatusCode()));
            } catch (Exception e) {
                Log.e(TAG, "getToken error", e);
                call.reject(e.getMessage(), e);
            }
        }).start();
    }

    /**
     * Indica si el JSON de AGC está presente (para diagnóstico).
     */
    @PluginMethod
    public void isConfigured(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok = false;
        try (InputStream is = getContext().getAssets().open(AGCONNECT_FILE)) {
            ok = is.read() != -1;
        } catch (Exception ignored) {
        }
        ret.put("configured", ok);
        call.resolve(ret);
    }
}
